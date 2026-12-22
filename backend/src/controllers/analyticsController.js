const { pool } = require("../config/db");

const EVENT_TYPES = {
  productViews: "PRODUCT_VIEWED",
  cartAdditions: "ADD_TO_CART",
  checkouts: "CHECKOUT_STARTED",
  purchases: "PURCHASE_COMPLETED",
};
const COMPLETED_ORDER_STATUS = "completed";

async function getOverview(request, response) {
  try {
    const result = await pool.query(
      `WITH event_totals AS (
         SELECT
           COUNT(*) FILTER (WHERE event_type = $1) AS total_product_views,
           COUNT(*) FILTER (WHERE event_type = $2) AS total_cart_additions,
           COUNT(*) FILTER (WHERE event_type = $3) AS total_checkouts,
           COUNT(*) FILTER (WHERE event_type = $4) AS total_purchases
         FROM customer_events
         WHERE user_id = $6
       ),
       order_totals AS (
         SELECT COALESCE(SUM(total_amount), 0) AS total_revenue
         FROM orders
         WHERE status = $5 AND user_id = $6
       )
       SELECT
         total_product_views,
         total_cart_additions,
         total_checkouts,
         total_purchases,
         total_revenue,
         CASE
           WHEN total_product_views = 0 THEN 0
           ELSE ROUND(total_purchases::numeric * 100 / total_product_views, 2)
         END AS purchase_conversion_rate,
         CASE
           WHEN total_cart_additions = 0 THEN 0
           ELSE ROUND(
             (total_cart_additions - total_purchases)::numeric * 100 /
               total_cart_additions,
             2
           )
         END AS cart_dropoff_rate,
         CASE
           WHEN total_checkouts = 0 THEN 0
           ELSE ROUND(
             (total_checkouts - total_purchases)::numeric * 100 /
               total_checkouts,
             2
           )
         END AS checkout_dropoff_rate
       FROM event_totals
       CROSS JOIN order_totals`,
      [
        EVENT_TYPES.productViews,
        EVENT_TYPES.cartAdditions,
        EVENT_TYPES.checkouts,
        EVENT_TYPES.purchases,
        COMPLETED_ORDER_STATUS,
        request.user.id,
      ]
    );
    const row = result.rows[0];

    return response.status(200).json({
      success: true,
      data: {
        total_product_views: Number(row.total_product_views),
        total_cart_additions: Number(row.total_cart_additions),
        total_checkouts: Number(row.total_checkouts),
        total_purchases: Number(row.total_purchases),
        total_revenue: Number(row.total_revenue),
        purchase_conversion_rate: Number(row.purchase_conversion_rate),
        cart_dropoff_rate: Number(row.cart_dropoff_rate),
        checkout_dropoff_rate: Number(row.checkout_dropoff_rate),
      },
    });
  } catch (error) {
    console.error("Failed to fetch analytics overview:", error.message);
    return response.status(500).json({
      success: false,
      message: "Failed to fetch analytics overview",
    });
  }
}

async function getTopProducts(request, response) {
  try {
    const result = await pool.query(
      `SELECT
         p.id AS product_id,
         p.name AS product_name,
         p.category,
         SUM(oi.quantity) AS total_quantity,
         SUM(oi.price * oi.quantity) AS total_revenue
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       JOIN products p ON p.id = oi.product_id
       WHERE o.status = $1 AND o.user_id = $2
       GROUP BY p.id, p.name, p.category
       ORDER BY total_quantity DESC, p.id ASC`,
      [COMPLETED_ORDER_STATUS, request.user.id]
    );

    return response.status(200).json({
      success: true,
      data: result.rows.map((row) => ({
        ...row,
        product_id: Number(row.product_id),
        total_quantity: Number(row.total_quantity),
        total_revenue: Number(row.total_revenue),
      })),
    });
  } catch (error) {
    console.error("Failed to fetch top products:", error.message);
    return response.status(500).json({
      success: false,
      message: "Failed to fetch top products",
    });
  }
}

async function getTopCategories(request, response) {
  try {
    const result = await pool.query(
      `SELECT
         p.category,
         SUM(oi.quantity) AS total_quantity,
         SUM(oi.price * oi.quantity) AS total_revenue
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       JOIN products p ON p.id = oi.product_id
       WHERE o.status = $1 AND o.user_id = $2
       GROUP BY p.category
       ORDER BY total_revenue DESC, p.category ASC`,
      [COMPLETED_ORDER_STATUS, request.user.id]
    );

    return response.status(200).json({
      success: true,
      data: result.rows.map((row) => ({
        ...row,
        total_quantity: Number(row.total_quantity),
        total_revenue: Number(row.total_revenue),
      })),
    });
  } catch (error) {
    console.error("Failed to fetch top categories:", error.message);
    return response.status(500).json({
      success: false,
      message: "Failed to fetch top categories",
    });
  }
}

async function getMostViewed(request, response) {
  try {
    const result = await pool.query(
      `SELECT
         p.id AS product_id,
         p.name AS product_name,
         p.category,
         COUNT(*) AS view_count
       FROM customer_events ce
       JOIN products p ON p.id = ce.product_id
       WHERE ce.event_type = $1 AND ce.user_id = $2
       GROUP BY p.id, p.name, p.category
       ORDER BY view_count DESC, p.id ASC`,
      [EVENT_TYPES.productViews, request.user.id]
    );

    return response.status(200).json({
      success: true,
      data: result.rows.map((row) => ({
        ...row,
        product_id: Number(row.product_id),
        view_count: Number(row.view_count),
      })),
    });
  } catch (error) {
    console.error("Failed to fetch most viewed products:", error.message);
    return response.status(500).json({
      success: false,
      message: "Failed to fetch most viewed products",
    });
  }
}

module.exports = {
  getOverview,
  getTopProducts,
  getTopCategories,
  getMostViewed,
};
