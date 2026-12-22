const { pool } = require("../config/db");

const EVENT_WEIGHTS = Object.freeze({
  PRODUCT_VIEWED: 1,
  ADD_TO_CART: 3,
  CHECKOUT_STARTED: 4,
  PURCHASE_COMPLETED: 5,
});

const RECOMMENDATION_WEIGHTS = Object.freeze({
  userPreference: 0.4,
  productRelationship: 0.25,
  popularity: 0.2,
  categorySimilarity: 0.15,
});

const POPULARITY_WEIGHTS = Object.freeze({
  orderFrequency: 0.6,
  quantityPurchased: 0.4,
});

const CATALOG_FALLBACK_WEIGHTS = Object.freeze({
  rating: 0.6,
  reviewCount: 0.4,
});

const CATEGORY_BASED_WEIGHTS = Object.freeze({
  categoryPreference: 0.7,
  popularity: 0.3,
});

const COMPLETED_ORDER_STATUS = "completed";
const PREFERENCE_HALF_LIFE_DAYS = 90;
const MAX_RECOMMENDATIONS_PER_GROUP = 8;
const EXCLUDE_PURCHASED_PRODUCTS = true;
const BEHAVIOR_EVENT_TYPES = Object.keys(EVENT_WEIGHTS).filter(
  (eventType) => eventType !== "PURCHASE_COMPLETED"
);

const PRODUCTS_AND_POPULARITY_QUERY = `
  WITH product_popularity AS (
    SELECT
      oi.product_id,
      COUNT(DISTINCT o.id)::integer AS order_count,
      COALESCE(SUM(oi.quantity), 0)::integer AS total_quantity
    FROM order_items oi
    JOIN orders o ON o.id = oi.order_id
    WHERE o.status = $1 AND oi.product_id IS NOT NULL
    GROUP BY oi.product_id
  )
  SELECT
    p.id,
    p.name,
    p.category,
    p.price,
    p.rating,
    p.review_count,
    p.image_url,
    COALESCE(pp.order_count, 0)::integer AS order_count,
    COALESCE(pp.total_quantity, 0)::integer AS total_quantity
  FROM products p
  LEFT JOIN product_popularity pp ON pp.product_id = p.id
  ORDER BY p.id ASC`;

const USER_EVENT_SIGNALS_QUERY = `
  WITH event_products AS (
    SELECT ce.product_id::bigint AS product_id, ce.event_type, ce.created_at
    FROM customer_events ce
    WHERE ce.user_id = $1
      AND ce.product_id IS NOT NULL
      AND ce.event_type = ANY($2::text[])

    UNION ALL

    SELECT
      CASE
        WHEN COALESCE(item->>'productId', item->>'product_id')
          ~ '^[1-9][0-9]{0,9}$'
        THEN COALESCE(item->>'productId', item->>'product_id')::bigint
      END AS product_id,
      ce.event_type,
      ce.created_at
    FROM customer_events ce
    CROSS JOIN LATERAL jsonb_array_elements(
      CASE
        WHEN jsonb_typeof(ce.metadata->'items') = 'array'
        THEN ce.metadata->'items'
        ELSE '[]'::jsonb
      END
    ) AS item
    WHERE ce.user_id = $1
      AND ce.product_id IS NULL
      AND ce.event_type = 'CHECKOUT_STARTED'
  )
  SELECT
    ep.product_id::integer AS product_id,
    p.category,
    ep.event_type,
    COUNT(DISTINCT ep.created_at::date)::integer AS interaction_days,
    MAX(ep.created_at) AS last_interaction
  FROM event_products ep
  JOIN products p ON p.id = ep.product_id
  GROUP BY ep.product_id, p.category, ep.event_type`;

const USER_PURCHASE_SIGNALS_QUERY = `
  SELECT
    oi.product_id,
    p.category,
    COUNT(DISTINCT o.id)::integer AS order_count,
    COALESCE(SUM(oi.quantity), 0)::integer AS total_quantity,
    MAX(o.created_at) AS last_purchase
  FROM orders o
  JOIN order_items oi ON oi.order_id = o.id
  JOIN products p ON p.id = oi.product_id
  WHERE o.user_id = $1
    AND o.status = $2
    AND oi.product_id IS NOT NULL
  GROUP BY oi.product_id, p.category`;

const CO_PURCHASE_RELATIONSHIPS_QUERY = `
  WITH seed_orders AS (
    SELECT o.id AS order_id, oi.product_id
    FROM orders o
    JOIN order_items oi ON oi.order_id = o.id
    WHERE o.status = $1
      AND oi.product_id = ANY($2::integer[])
  ),
  seed_order_counts AS (
    SELECT product_id, COUNT(DISTINCT order_id)::integer AS order_count
    FROM seed_orders
    GROUP BY product_id
  )
  SELECT
    seed.product_id AS source_product_id,
    related.product_id AS related_product_id,
    COUNT(DISTINCT seed.order_id)::integer AS co_order_count,
    MAX(source.order_count)::integer AS source_order_count
  FROM seed_orders seed
  JOIN order_items related
    ON related.order_id = seed.order_id
   AND related.product_id <> seed.product_id
  JOIN seed_order_counts source ON source.product_id = seed.product_id
  GROUP BY seed.product_id, related.product_id`;

function toNumber(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function toPositiveId(value) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function recencyMultiplier(timestamp, now) {
  if (!timestamp) {
    return 1;
  }

  const timestampValue = new Date(timestamp).getTime();
  if (!Number.isFinite(timestampValue)) {
    return 1;
  }

  const ageInDays = Math.max(0, (now - timestampValue) / 86_400_000);
  return 0.5 ** (ageInDays / PREFERENCE_HALF_LIFE_DAYS);
}

function normalizedLogScore(value, maximum) {
  if (value <= 0 || maximum <= 0) {
    return 0;
  }

  return Math.log1p(value) / Math.log1p(maximum);
}

function clampScore(value) {
  return Math.min(1, Math.max(0, value));
}

function maximum(values) {
  let result = 0;
  for (const value of values) {
    result = Math.max(result, value);
  }
  return result;
}

function normalizeProduct(row) {
  return {
    id: toPositiveId(row.id),
    name: row.name,
    category: row.category,
    price: toNumber(row.price),
    rating: row.rating == null ? null : toNumber(row.rating),
    review_count: Math.max(0, toNumber(row.review_count)),
    image_url: row.image_url ?? null,
    orderCount: Math.max(0, toNumber(row.order_count)),
    totalQuantity: Math.max(0, toNumber(row.total_quantity)),
  };
}

function createRecommendation(product, score, reason) {
  return {
    product_id: product.id,
    product_name: product.name,
    category: product.category,
    price: product.price,
    rating: product.rating,
    review_count: product.review_count,
    image_url: product.image_url,
    score: Number(clampScore(score).toFixed(4)),
    reason,
  };
}

function buildRecommendationGroups({
  products: productRows = [],
  events: eventRows = [],
  purchases: purchaseRows = [],
  coPurchases: coPurchaseRows = [],
  now = Date.now(),
}) {
  const products = productRows
    .map(normalizeProduct)
    .filter((product) => product.id !== null);
  const productsById = new Map(products.map((product) => [product.id, product]));
  const purchasedProductIds = new Set();
  const productPreferencePoints = new Map();
  const categoryPreferencePoints = new Map();
  let interactionDays = 0;

  function addPreference(productIdValue, category, points) {
    const productId = toPositiveId(productIdValue);
    if (!productId || !productsById.has(productId) || points <= 0) {
      return;
    }

    productPreferencePoints.set(
      productId,
      (productPreferencePoints.get(productId) ?? 0) + points
    );

    if (category) {
      categoryPreferencePoints.set(
        category,
        (categoryPreferencePoints.get(category) ?? 0) + points
      );
    }
  }

  for (const event of eventRows) {
    const eventType = event.event_type;
    const weight = EVENT_WEIGHTS[eventType];
    const days = Math.max(0, toNumber(event.interaction_days));

    if (!weight || eventType === "PURCHASE_COMPLETED" || days === 0) {
      continue;
    }

    interactionDays += days;
    const points =
      weight *
      Math.sqrt(days) *
      recencyMultiplier(event.last_interaction, now);
    const product = productsById.get(toPositiveId(event.product_id));
    addPreference(event.product_id, event.category ?? product?.category, points);
  }

  // Completed order lines are canonical for purchase weight, avoiding duplicate purchase events.
  for (const purchase of purchaseRows) {
    const productId = toPositiveId(purchase.product_id);
    const orderCount = Math.max(0, toNumber(purchase.order_count));

    if (!productId || orderCount === 0) {
      continue;
    }

    purchasedProductIds.add(productId);
    const product = productsById.get(productId);
    const points =
      EVENT_WEIGHTS.PURCHASE_COMPLETED *
      Math.sqrt(orderCount) *
      recencyMultiplier(purchase.last_purchase, now);
    addPreference(
      productId,
      purchase.category ?? product?.category,
      points
    );
  }

  const maxProductPreference = maximum(productPreferencePoints.values());
  const maxCategoryPreference = maximum(categoryPreferencePoints.values());
  const categoryScores = new Map(
    [...categoryPreferencePoints].map(([category, points]) => [
      category,
      maxCategoryPreference === 0 ? 0 : points / maxCategoryPreference,
    ])
  );
  const preferredCategories = [...categoryScores]
    .map(([category, score]) => ({
      category,
      score: Number(clampScore(score).toFixed(4)),
    }))
    .sort((first, second) => second.score - first.score);

  const maxOrderCount = maximum(products.map((product) => product.orderCount));
  const maxQuantity = maximum(products.map((product) => product.totalQuantity));
  const hasPurchasePopularity = products.some(
    (product) => product.orderCount > 0 || product.totalQuantity > 0
  );
  const maxReviewCount = maximum(products.map((product) => product.review_count));
  const hasCatalogQualitySignals = products.some(
    (product) => (product.rating ?? 0) > 0 || product.review_count > 0
  );

  const popularityScores = new Map(
    products.map((product) => {
      if (hasPurchasePopularity) {
        return [
          product.id,
          POPULARITY_WEIGHTS.orderFrequency *
            normalizedLogScore(product.orderCount, maxOrderCount) +
            POPULARITY_WEIGHTS.quantityPurchased *
              normalizedLogScore(product.totalQuantity, maxQuantity),
        ];
      }

      const ratingScore = clampScore((product.rating ?? 0) / 5);
      const reviewScore = normalizedLogScore(
        product.review_count,
        maxReviewCount
      );

      return [
        product.id,
        CATALOG_FALLBACK_WEIGHTS.rating * ratingScore +
          CATALOG_FALLBACK_WEIGHTS.reviewCount * reviewScore,
      ];
    })
  );

  const relationsByCandidate = new Map();
  for (const relation of coPurchaseRows) {
    const sourceId = toPositiveId(relation.source_product_id);
    const relatedId = toPositiveId(relation.related_product_id);
    const coOrderCount = Math.max(0, toNumber(relation.co_order_count));
    const sourceOrderCount = Math.max(
      0,
      toNumber(relation.source_order_count)
    );

    if (
      !sourceId ||
      !relatedId ||
      sourceId === relatedId ||
      coOrderCount === 0 ||
      sourceOrderCount === 0
    ) {
      continue;
    }

    const candidateRelations = relationsByCandidate.get(relatedId) ?? new Map();
    candidateRelations.set(
      sourceId,
      Math.max(
        candidateRelations.get(sourceId) ?? 0,
        clampScore(coOrderCount / sourceOrderCount)
      )
    );
    relationsByCandidate.set(relatedId, candidateRelations);
  }

  function relationshipScore(productId, sourceIds) {
    const candidateRelations = relationsByCandidate.get(productId);
    if (!candidateRelations || sourceIds.size === 0) {
      return 0;
    }

    let score = 0;
    for (const sourceId of sourceIds) {
      score = Math.max(score, candidateRelations.get(sourceId) ?? 0);
    }
    return score;
  }

  const excludedProductIds = EXCLUDE_PURCHASED_PRODUCTS
    ? purchasedProductIds
    : new Set();
  const candidates = products.filter(
    (product) => !excludedProductIds.has(product.id)
  );
  const preferredProductIds = new Set(productPreferencePoints.keys());
  const hasUserProfile =
    interactionDays > 0 || purchasedProductIds.size > 0;

  const personalized = hasUserProfile
    ? candidates
        .map((product) => {
          const userPreferenceScore =
            maxProductPreference === 0
              ? 0
              : (productPreferencePoints.get(product.id) ?? 0) /
                maxProductPreference;
          const categorySimilarityScore =
            categoryScores.get(product.category) ?? 0;
          const relatedToUserActivity = relationshipScore(
            product.id,
            preferredProductIds
          );
          const frequentlyBoughtTogetherScore = relationshipScore(
            product.id,
            purchasedProductIds
          );
          const popularityScore = popularityScores.get(product.id) ?? 0;
          const components = [
            {
              score:
                RECOMMENDATION_WEIGHTS.userPreference * userPreferenceScore,
              reason: `Based on your interest in ${product.category}`,
            },
            {
              score:
                RECOMMENDATION_WEIGHTS.productRelationship *
                relatedToUserActivity,
              reason: frequentlyBoughtTogetherScore > 0
                ? "Frequently bought with products you purchased"
                : "Frequently bought with products you viewed",
            },
            {
              score: RECOMMENDATION_WEIGHTS.popularity * popularityScore,
              reason: hasPurchasePopularity
                ? "Popular among customers"
                : hasCatalogQualitySignals
                  ? "Highly rated in the BUYFLOW catalog"
                  : "Explore products in the BUYFLOW catalog",
            },
            {
              score:
                RECOMMENDATION_WEIGHTS.categorySimilarity *
                categorySimilarityScore,
              reason: `Based on your interest in ${product.category}`,
            },
          ];
          const score = components.reduce(
            (total, component) => total + component.score,
            0
          );
          const reason = components
            .filter((component) => component.score > 0)
            .sort((first, second) => second.score - first.score)[0]?.reason;

          return {
            recommendation: createRecommendation(product, score, reason),
            score,
          };
        })
        .filter(({ score }) => score > 0)
        .sort((first, second) => second.score - first.score)
        .slice(0, MAX_RECOMMENDATIONS_PER_GROUP)
        .map(({ recommendation }) => recommendation)
    : [];

  const frequentlyBoughtTogether = candidates
    .map((product) => ({
      product,
      score: relationshipScore(product.id, purchasedProductIds),
    }))
    .filter(({ score }) => score > 0)
    .sort((first, second) => second.score - first.score)
    .slice(0, MAX_RECOMMENDATIONS_PER_GROUP)
    .map(({ product, score }) =>
      createRecommendation(
        product,
        score,
        "Frequently bought with products you purchased"
      )
    );

  const popular = candidates
    .map((product) => ({
      product,
      score: popularityScores.get(product.id) ?? 0,
    }))
    .filter(
      ({ score }) =>
        score > 0 ||
        (!hasPurchasePopularity && !hasCatalogQualitySignals)
    )
    .sort((first, second) => second.score - first.score)
    .slice(0, MAX_RECOMMENDATIONS_PER_GROUP)
    .map(({ product, score }) =>
      createRecommendation(
        product,
        score,
        hasPurchasePopularity
          ? "Popular among customers"
          : hasCatalogQualitySignals
            ? "Highly rated in the BUYFLOW catalog"
            : "Explore products in the BUYFLOW catalog"
      )
    );

  const categoryBased = candidates
    .map((product) => {
      const categoryScore = categoryScores.get(product.category) ?? 0;
      const popularityScore = popularityScores.get(product.id) ?? 0;
      return {
        product,
        score:
          CATEGORY_BASED_WEIGHTS.categoryPreference * categoryScore +
          CATEGORY_BASED_WEIGHTS.popularity * popularityScore,
      };
    })
    .filter(({ product }) => categoryScores.has(product.category))
    .sort((first, second) => second.score - first.score)
    .slice(0, MAX_RECOMMENDATIONS_PER_GROUP)
    .map(({ product, score }) =>
      createRecommendation(
        product,
        score,
        `Based on your interest in ${product.category}`
      )
    );

  const mode = purchasedProductIds.size > 0
    ? "purchase_history"
    : interactionDays > 0
      ? "behavior"
      : "cold_start";

  return {
    recommendations: {
      personalized,
      frequently_bought_together: frequentlyBoughtTogether,
      popular,
      category_based: categoryBased,
    },
    profile: {
      mode,
      interaction_days: interactionDays,
      purchased_product_count: purchasedProductIds.size,
      popularity_source: hasPurchasePopularity
        ? "completed_orders"
        : hasCatalogQualitySignals
          ? "catalog_ratings"
          : "product_catalog",
      preferred_categories: preferredCategories.slice(0, 5),
    },
  };
}

async function getRecommendationsForUser(userId) {
  if (!Number.isSafeInteger(userId) || userId <= 0) {
    throw new TypeError("A valid authenticated user ID is required.");
  }

  const [productsResult, eventsResult, purchasesResult] = await Promise.all([
    pool.query(PRODUCTS_AND_POPULARITY_QUERY, [COMPLETED_ORDER_STATUS]),
    pool.query(USER_EVENT_SIGNALS_QUERY, [userId, BEHAVIOR_EVENT_TYPES]),
    pool.query(USER_PURCHASE_SIGNALS_QUERY, [
      userId,
      COMPLETED_ORDER_STATUS,
    ]),
  ]);

  const seedProductIds = new Set([
    ...eventsResult.rows.map((row) => toPositiveId(row.product_id)),
    ...purchasesResult.rows.map((row) => toPositiveId(row.product_id)),
  ]);
  seedProductIds.delete(null);

  const coPurchaseResult = seedProductIds.size
    ? await pool.query(CO_PURCHASE_RELATIONSHIPS_QUERY, [
        COMPLETED_ORDER_STATUS,
        [...seedProductIds],
      ])
    : { rows: [] };

  return buildRecommendationGroups({
    products: productsResult.rows,
    events: eventsResult.rows,
    purchases: purchasesResult.rows,
    coPurchases: coPurchaseResult.rows,
  });
}

module.exports = {
  EVENT_WEIGHTS,
  RECOMMENDATION_WEIGHTS,
  buildRecommendationGroups,
  getRecommendationsForUser,
};
