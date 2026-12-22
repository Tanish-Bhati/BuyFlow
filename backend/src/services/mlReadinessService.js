const { pool } = require("../config/db");

const ML_READINESS_THRESHOLDS = Object.freeze({
  usersWithInteractions: 10,
  productsWithInteractions: 5,
  uniqueUserProductInteractions: 30,
  usersWithMultipleProducts: 3,
});

const DATASET_STATS_QUERY = `
  WITH event_products AS (
    SELECT ce.user_id, ce.product_id::bigint AS product_id,
           ce.event_type, ce.created_at
    FROM customer_events ce
    WHERE ce.user_id IS NOT NULL
      AND ce.product_id IS NOT NULL
      AND ce.event_type IN ('PRODUCT_VIEWED', 'ADD_TO_CART', 'CHECKOUT_STARTED')

    UNION ALL

    SELECT ce.user_id,
           CASE
             WHEN COALESCE(item->>'productId', item->>'product_id')
               ~ '^[1-9][0-9]{0,9}$'
             THEN COALESCE(item->>'productId', item->>'product_id')::bigint
           END AS product_id,
           ce.event_type, ce.created_at
    FROM customer_events ce
    CROSS JOIN LATERAL jsonb_array_elements(
      CASE
        WHEN jsonb_typeof(ce.metadata->'items') = 'array'
        THEN ce.metadata->'items'
        ELSE '[]'::jsonb
      END
    ) AS item
    WHERE ce.user_id IS NOT NULL
      AND ce.product_id IS NULL
      AND ce.event_type = 'CHECKOUT_STARTED'
  ),
  event_signals AS (
    SELECT ep.user_id, ep.product_id, ep.event_type,
           COUNT(DISTINCT ep.created_at::date)::integer AS signal_count,
           MAX(ep.created_at) AS last_interaction
    FROM event_products ep
    JOIN products p ON p.id = ep.product_id
    GROUP BY ep.user_id, ep.product_id, ep.event_type
  ),
  purchase_signals AS (
    SELECT o.user_id, oi.product_id,
           COUNT(DISTINCT o.id)::integer AS signal_count,
           MAX(o.created_at) AS last_interaction
    FROM orders o
    JOIN order_items oi ON oi.order_id = o.id
    JOIN products p ON p.id = oi.product_id
    WHERE o.status = 'completed'
      AND o.user_id IS NOT NULL
    GROUP BY o.user_id, oi.product_id
  ),
  weighted_signals AS (
    SELECT es.user_id, es.product_id, es.signal_count,
           (CASE es.event_type
              WHEN 'PRODUCT_VIEWED' THEN 1.0
              WHEN 'ADD_TO_CART' THEN 3.0
              WHEN 'CHECKOUT_STARTED' THEN 4.0
            END)
           * SQRT(es.signal_count::numeric)
           * COALESCE(
               POWER(
                 0.5::numeric,
                 GREATEST(
                   0,
                   EXTRACT(
                     EPOCH FROM (
                       (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')
                       - es.last_interaction
                     )
                   )
                     / 86400.0
                 ) / 90.0
               ),
               1
             ) AS weighted_score
    FROM event_signals es

    UNION ALL

    SELECT ps.user_id, ps.product_id, ps.signal_count,
           5.0 * SQRT(ps.signal_count::numeric)
           * COALESCE(
               POWER(
                 0.5::numeric,
                 GREATEST(
                   0,
                   EXTRACT(
                     EPOCH FROM (
                       (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')
                       - ps.last_interaction
                     )
                   )
                     / 86400.0
                 ) / 90.0
               ),
               1
             ) AS weighted_score
    FROM purchase_signals ps
  ),
  user_product_signals AS (
    SELECT user_id, product_id,
           SUM(signal_count)::bigint AS signal_count,
           SUM(weighted_score)::numeric AS weighted_score
    FROM weighted_signals
    GROUP BY user_id, product_id
  ),
  active_stats AS (
    SELECT COUNT(DISTINCT user_id)::integer AS users_with_interactions,
           COUNT(DISTINCT product_id)::integer AS products_with_interactions,
           COUNT(*)::integer AS unique_user_product_interactions,
           COALESCE(SUM(signal_count), 0)::bigint AS total_interactions,
           COALESCE(SUM(weighted_score), 0)::numeric
             AS total_weighted_interactions
    FROM user_product_signals
  ),
  multi_product_users AS (
    SELECT user_id
    FROM user_product_signals
    GROUP BY user_id
    HAVING COUNT(DISTINCT product_id) >= 2
  )
  SELECT
    (SELECT COUNT(*)::integer FROM users) AS users,
    (SELECT COUNT(*)::integer FROM products) AS products,
    (SELECT COUNT(DISTINCT o.id)::integer
     FROM orders o WHERE o.status = 'completed') AS completed_orders,
    (SELECT COUNT(DISTINCT o.user_id)::integer
     FROM orders o
     WHERE o.status = 'completed' AND o.user_id IS NOT NULL)
       AS users_with_purchases,
    (SELECT COUNT(DISTINCT oi.product_id)::integer
     FROM orders o
     JOIN order_items oi ON oi.order_id = o.id
     WHERE o.status = 'completed' AND oi.product_id IS NOT NULL)
       AS products_purchased,
    a.users_with_interactions,
    a.products_with_interactions,
    a.unique_user_product_interactions,
    a.total_interactions,
    a.total_weighted_interactions,
    (SELECT COUNT(*)::integer FROM multi_product_users)
      AS users_with_multiple_products
  FROM active_stats a`;

function toCount(value) {
  const count = Number(value);
  if (!Number.isSafeInteger(count) || count < 0) {
    throw new TypeError("The ML dataset query returned an invalid count.");
  }
  return count;
}

function buildDatasetReadiness(row) {
  const users = toCount(row.users);
  const products = toCount(row.products);
  const usersWithInteractions = toCount(row.users_with_interactions);
  const productsWithInteractions = toCount(row.products_with_interactions);
  const uniqueInteractions = toCount(row.unique_user_product_interactions);
  const multiProductUsers = toCount(row.users_with_multiple_products);
  const activeCellCount = usersWithInteractions * productsWithInteractions;
  const density = activeCellCount
    ? uniqueInteractions / activeCellCount
    : 0;
  const datasetReady =
    usersWithInteractions >= ML_READINESS_THRESHOLDS.usersWithInteractions &&
    productsWithInteractions >=
      ML_READINESS_THRESHOLDS.productsWithInteractions &&
    uniqueInteractions >=
      ML_READINESS_THRESHOLDS.uniqueUserProductInteractions &&
    multiProductUsers >=
      ML_READINESS_THRESHOLDS.usersWithMultipleProducts;
  const weightedInteractions = Number(row.total_weighted_interactions);

  if (!Number.isFinite(weightedInteractions) || weightedInteractions < 0) {
    throw new TypeError(
      "The ML dataset query returned an invalid weighted interaction total."
    );
  }

  return {
    dataset_ready: datasetReady,
    dataset: {
      users,
      products,
      users_with_interactions: usersWithInteractions,
      products_with_interactions: productsWithInteractions,
      total_interactions: toCount(row.total_interactions),
      unique_user_product_interactions: uniqueInteractions,
      total_weighted_interactions: Number(weightedInteractions.toFixed(4)),
      users_with_multiple_products: multiProductUsers,
      users_with_purchases: toCount(row.users_with_purchases),
      products_purchased: toCount(row.products_purchased),
      completed_orders: toCount(row.completed_orders),
      matrix_density: Number(density.toFixed(4)),
    },
  };
}

async function getRecommendationDatasetReadiness() {
  const result = await pool.query(DATASET_STATS_QUERY);
  if (result.rows.length !== 1) {
    throw new Error("The ML dataset query returned an invalid response.");
  }
  return buildDatasetReadiness(result.rows[0]);
}

module.exports = {
  DATASET_STATS_QUERY,
  ML_READINESS_THRESHOLDS,
  buildDatasetReadiness,
  getRecommendationDatasetReadiness,
};
