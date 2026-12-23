const { pool } = require("../config/db");

const MAX_INTEGER = 2147483647;
const MAX_QUANTITY = 10000;
const MAX_TOTAL_CENTS = 9999999999;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isPositiveInteger(value) {
  return Number.isSafeInteger(value) && value > 0 && value <= MAX_INTEGER;
}

async function createOrder(request, response) {
  const body = request.body ?? {};
  const { items } = body;
  const idempotencyKey = body.idempotency_key ?? null;

  if (!Array.isArray(items) || items.length === 0) {
    return response.status(400).json({
      success: false,
      message: "items must be a non-empty array",
    });
  }

  if (idempotencyKey !== null && !UUID_PATTERN.test(idempotencyKey)) {
    return response.status(400).json({
      success: false,
      message: "idempotency_key must be a valid UUID",
    });
  }

  for (const item of items) {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      return response.status(400).json({
        success: false,
        message: "Each item must be an object",
      });
    }

    if (!isPositiveInteger(item.product_id)) {
      return response.status(400).json({
        success: false,
        message: "Each product_id must be a valid positive integer",
      });
    }

    if (!isPositiveInteger(item.quantity) || item.quantity > MAX_QUANTITY) {
      return response.status(400).json({
        success: false,
        message: "Each quantity must be a valid positive integer",
      });
    }

  }

  const quantities = new Map();
  for (const item of items) {
    const quantity = (quantities.get(item.product_id) ?? 0) + item.quantity;
    if (quantity > MAX_QUANTITY) {
      return response.status(400).json({
        success: false,
        message: "The total quantity of a product is too large.",
      });
    }
    quantities.set(item.product_id, quantity);
  }

  let client;
  let transactionStarted = false;

  try {
    client = await pool.connect();
    await client.query("BEGIN");
    transactionStarted = true;

    const productIds = [...quantities.keys()];
    const productResult = await client.query(
      `SELECT id, price
       FROM products
       WHERE id = ANY($1::integer[])`,
      [productIds]
    );

    if (productResult.rowCount !== productIds.length) {
      await client.query("ROLLBACK");
      transactionStarted = false;
      return response.status(400).json({
        success: false,
        message: "One or more order products do not exist.",
      });
    }

    const productsById = new Map(
      productResult.rows.map((product) => [product.id, Number(product.price)])
    );
    const subtotalCents = [...quantities].reduce(
      (sum, [productId, quantity]) =>
        sum + Math.round(productsById.get(productId) * 100) * quantity,
      0
    );
    const deliveryCents = subtotalCents === 0 || subtotalCents >= 500000
      ? 0
      : 9900;
    const totalAmount = (subtotalCents + deliveryCents) / 100;

    if (
      !Number.isSafeInteger(subtotalCents) ||
      subtotalCents + deliveryCents > MAX_TOTAL_CENTS
    ) {
      await client.query("ROLLBACK");
      transactionStarted = false;
      return response.status(400).json({
        success: false,
        message: "The order total is too large.",
      });
    }

    const orderResult = await client.query(
      `INSERT INTO orders (user_id, total_amount, idempotency_key)
       VALUES ($1, $2, $3)
       ON CONFLICT (user_id, idempotency_key)
         WHERE idempotency_key IS NOT NULL
       DO NOTHING
       RETURNING id`,
      [request.user.id, totalAmount, idempotencyKey]
    );

    if (orderResult.rowCount === 0) {
      const existingOrderResult = await client.query(
        `SELECT o.id, o.total_amount,
                COALESCE(
                  (SELECT SUM(oi.price * oi.quantity)
                   FROM order_items oi
                   WHERE oi.order_id = o.id),
                  0
                ) AS subtotal,
                ce.id AS purchase_event_id,
                ce.product_id AS purchase_event_product_id,
                ce.event_type AS purchase_event_type,
                ce.metadata AS purchase_event_metadata,
                ce.created_at AS purchase_event_created_at
         FROM orders o
         LEFT JOIN LATERAL (
           SELECT id, product_id, event_type, metadata, created_at
           FROM customer_events
           WHERE user_id = o.user_id
             AND event_type = 'PURCHASE_COMPLETED'
             AND metadata->>'order_id' = o.id::text
           ORDER BY id
           LIMIT 1
         ) ce ON TRUE
         WHERE o.user_id = $1 AND o.idempotency_key = $2`,
        [request.user.id, idempotencyKey]
      );
      const existingOrder = existingOrderResult.rows[0];

      if (!existingOrder || !existingOrder.purchase_event_id) {
        throw new Error("The existing order could not be restored.");
      }

      const existingSubtotal = Number(existingOrder.subtotal);
      const existingTotal = Number(existingOrder.total_amount);
      await client.query("COMMIT");
      transactionStarted = false;

      return response.status(201).json({
        success: true,
        message: "Order created successfully",
        data: {
          order_id: existingOrder.id,
          subtotal: existingSubtotal,
          delivery: existingTotal - existingSubtotal,
          total_amount: existingTotal,
          purchase_event: {
            id: existingOrder.purchase_event_id,
            product_id: existingOrder.purchase_event_product_id,
            event_type: existingOrder.purchase_event_type,
            metadata: existingOrder.purchase_event_metadata,
            created_at: existingOrder.purchase_event_created_at,
          },
        },
      });
    }

    const orderId = orderResult.rows[0].id;

    for (const [productId, quantity] of quantities) {
      await client.query(
        `INSERT INTO order_items (order_id, product_id, quantity, price)
         VALUES ($1, $2, $3, $4)`,
        [orderId, productId, quantity, productsById.get(productId)]
      );
    }

    const purchaseEventResult = await client.query(
      `INSERT INTO customer_events (user_id, product_id, event_type, metadata)
       VALUES ($1, $2, 'PURCHASE_COMPLETED', $3::jsonb)
       RETURNING id, product_id, event_type, metadata, created_at`,
      [
        request.user.id,
        productIds.length === 1 ? productIds[0] : null,
        JSON.stringify({
          order_id: orderId,
          items: [...quantities].map(([productId, quantity]) => ({
            product_id: productId,
            quantity,
            unit_price: productsById.get(productId),
          })),
        }),
      ]
    );

    await client.query("DELETE FROM cart_items WHERE user_id = $1", [
      request.user.id,
    ]);

    await client.query("COMMIT");
    transactionStarted = false;

    return response.status(201).json({
      success: true,
      message: "Order created successfully",
      data: {
        order_id: orderId,
        subtotal: subtotalCents / 100,
        delivery: deliveryCents / 100,
        total_amount: totalAmount,
        purchase_event: purchaseEventResult.rows[0],
      },
    });
  } catch (error) {
    if (client && transactionStarted) {
      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        console.error("Failed to roll back order transaction:", rollbackError.message);
      }
    }

    if (error.code === "23503") {
      return response.status(400).json({
        success: false,
        message: "An order product does not exist.",
      });
    }

    console.error("Failed to create order:", error.message);
    return response.status(500).json({
      success: false,
      message: "Failed to create order",
    });
  } finally {
    if (client) {
      client.release();
    }
  }
}

async function getOrders(request, response) {
  try {
    const result = await pool.query(
      `SELECT o.id, o.total_amount, o.status, o.created_at,
              COALESCE(
                json_agg(
                  json_build_object(
                    'product_id', p.id,
                    'name', p.name,
                    'category', p.category,
                    'quantity', oi.quantity,
                    'price', oi.price
                  )
                ) FILTER (WHERE oi.id IS NOT NULL),
                '[]'::json
              ) AS items
       FROM orders o
       LEFT JOIN order_items oi ON oi.order_id = o.id
       LEFT JOIN products p ON p.id = oi.product_id
       WHERE o.user_id = $1
       GROUP BY o.id
       ORDER BY o.created_at DESC, o.id DESC`,
      [request.user.id]
    );

    return response.status(200).json({
      success: true,
      data: result.rows,
    });
  } catch (error) {
    console.error("Failed to fetch orders:", error.message);
    return response.status(500).json({
      success: false,
      message: "Unable to load your orders right now.",
    });
  }
}

module.exports = { createOrder, getOrders };
