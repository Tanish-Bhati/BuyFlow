const { pool } = require("../config/db");

const MAX_INTEGER = 2147483647;
const MAX_CART_QUANTITY = 10000;

function isPositiveInteger(value) {
  return Number.isSafeInteger(value) && value > 0 && value <= MAX_INTEGER;
}

async function getCart(request, response) {
  try {
    const result = await pool.query(
      `SELECT p.id, p.name, p.category, p.price, p.rating, p.review_count,
              p.description, p.image_url, ci.quantity
       FROM cart_items ci
       JOIN products p ON p.id = ci.product_id
       WHERE ci.user_id = $1
       ORDER BY ci.created_at ASC, p.id ASC`,
      [request.user.id]
    );

    return response.status(200).json({
      success: true,
      data: result.rows,
    });
  } catch (error) {
    console.error("Failed to fetch cart:", error.message);
    return response.status(500).json({
      success: false,
      message: "Unable to load your cart right now.",
    });
  }
}

async function saveCart(request, response) {
  const { items } = request.body ?? {};

  if (!Array.isArray(items) || items.length > 100) {
    return response.status(400).json({
      success: false,
      message: "items must be an array containing no more than 100 products.",
    });
  }

  const productQuantities = new Map();
  for (const item of items) {
    if (
      !item ||
      typeof item !== "object" ||
      Array.isArray(item) ||
      !isPositiveInteger(item.product_id) ||
      !Number.isSafeInteger(item.quantity) ||
      item.quantity <= 0 ||
      item.quantity > MAX_CART_QUANTITY ||
      productQuantities.has(item.product_id)
    ) {
      return response.status(400).json({
        success: false,
        message: "Each cart item needs a unique product_id and valid quantity.",
      });
    }

    productQuantities.set(item.product_id, item.quantity);
  }

  let client;
  let transactionStarted = false;

  try {
    client = await pool.connect();
    await client.query("BEGIN");
    transactionStarted = true;

    const productIds = [...productQuantities.keys()];
    if (productIds.length > 0) {
      const products = await client.query(
        "SELECT id FROM products WHERE id = ANY($1::integer[])",
        [productIds]
      );

      if (products.rowCount !== productIds.length) {
        await client.query("ROLLBACK");
        transactionStarted = false;
        return response.status(400).json({
          success: false,
          message: "One or more cart products do not exist.",
        });
      }
    }

    await client.query("DELETE FROM cart_items WHERE user_id = $1", [
      request.user.id,
    ]);

    for (const [productId, quantity] of productQuantities) {
      await client.query(
        `INSERT INTO cart_items (user_id, product_id, quantity)
         VALUES ($1, $2, $3)`,
        [request.user.id, productId, quantity]
      );
    }

    await client.query("COMMIT");
    transactionStarted = false;

    return getCart(request, response);
  } catch (error) {
    if (client && transactionStarted) {
      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        console.error("Failed to roll back cart update:", rollbackError.message);
      }
    }

    console.error("Failed to save cart:", error.message);
    return response.status(500).json({
      success: false,
      message: "Unable to save your cart right now.",
    });
  } finally {
    if (client) {
      client.release();
    }
  }
}

async function clearCart(request, response) {
  try {
    await pool.query("DELETE FROM cart_items WHERE user_id = $1", [
      request.user.id,
    ]);
    return response.status(200).json({
      success: true,
      data: [],
    });
  } catch (error) {
    console.error("Failed to clear cart:", error.message);
    return response.status(500).json({
      success: false,
      message: "Unable to clear your cart right now.",
    });
  }
}

module.exports = { getCart, saveCart, clearCart };
