const { pool } = require("../config/db");

const EVENT_TYPES = new Set([
  "PRODUCT_VIEWED",
  "ADD_TO_CART",
  "CHECKOUT_STARTED",
]);
const MAX_INTEGER = 2147483647;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function createEvent(request, response) {
  const body = request.body ?? {};
  const productId = body.product_id ?? null;
  const { event_type: eventType } = body;
  const metadata = body.metadata ?? {};
  const idempotencyKey = body.idempotency_key ?? null;

  if (typeof eventType !== "string" || !EVENT_TYPES.has(eventType)) {
    return response.status(400).json({
      success: false,
      message: "event_type must be a supported customer activity event",
    });
  }

  if (
    productId !== null &&
    (!Number.isSafeInteger(productId) ||
      productId <= 0 ||
      productId > MAX_INTEGER)
  ) {
    return response.status(400).json({
      success: false,
      message: "product_id must be null or a valid positive integer",
    });
  }

  if (typeof metadata !== "object" || Array.isArray(metadata)) {
    return response.status(400).json({
      success: false,
      message: "metadata must be a JSON object",
    });
  }

  if (idempotencyKey !== null && !UUID_PATTERN.test(idempotencyKey)) {
    return response.status(400).json({
      success: false,
      message: "idempotency_key must be a valid UUID",
    });
  }

  try {
    await pool.query(
      `INSERT INTO customer_events
         (user_id, product_id, event_type, idempotency_key, metadata)
       VALUES ($1, $2, $3, $4, $5::jsonb)
       ON CONFLICT (user_id, event_type, idempotency_key)
         WHERE idempotency_key IS NOT NULL
       DO NOTHING`,
      [
        request.user.id,
        productId,
        eventType,
        idempotencyKey,
        JSON.stringify(metadata),
      ]
    );

    return response.status(201).json({
      success: true,
      message: "Event recorded successfully",
    });
  } catch (error) {
    if (error.code === "23503") {
      return response.status(400).json({
        success: false,
        message: "The event product does not exist.",
      });
    }

    console.error("Failed to record customer event:", error.message);
    return response.status(500).json({
      success: false,
      message: "Failed to record event",
    });
  }
}

async function getEvents(request, response) {
  try {
    const result = await pool.query(
      `SELECT ce.id, ce.product_id, ce.event_type, ce.idempotency_key,
              ce.metadata, ce.created_at,
              p.name AS product_name, p.category
       FROM customer_events ce
       LEFT JOIN products p ON p.id = ce.product_id
       WHERE ce.user_id = $1
       ORDER BY ce.created_at ASC, ce.id ASC`,
      [request.user.id]
    );

    return response.status(200).json({
      success: true,
      data: result.rows,
    });
  } catch (error) {
    console.error("Failed to fetch customer events:", error.message);
    return response.status(500).json({
      success: false,
      message: "Unable to load your customer journey right now.",
    });
  }
}

module.exports = { createEvent, getEvents };
