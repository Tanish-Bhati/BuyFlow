const assert = require("node:assert/strict");
const test = require("node:test");
const {
  buildRecommendationGroups,
} = require("./recommendationService");

const NOW = Date.parse("2026-03-01T00:00:00.000Z");
const RECENT = new Date(NOW).toISOString();

function makeProduct(id, overrides = {}) {
  return {
    id,
    name: `Product ${id}`,
    category: "Accessories",
    price: "100.00",
    rating: "4.5",
    review_count: 10,
    image_url: null,
    order_count: 0,
    total_quantity: 0,
    ...overrides,
  };
}

test("combines normalized signals and returns completed-order relationships", () => {
  const result = buildRecommendationGroups({
    now: NOW,
    products: [
      makeProduct(1, { name: "Viewed product" }),
      makeProduct(2, {
        name: "Related product",
        order_count: 1,
        total_quantity: 1,
      }),
    ],
    events: [
      {
        product_id: 1,
        category: "Accessories",
        event_type: "PRODUCT_VIEWED",
        interaction_days: 1,
        last_interaction: RECENT,
      },
    ],
    coPurchases: [
      {
        source_product_id: 1,
        related_product_id: 2,
        co_order_count: 1,
        source_order_count: 1,
      },
    ],
  });

  const related = result.recommendations.personalized.find(
    (product) => product.product_id === 2
  );
  assert.equal(related.score, 0.6);
  assert.equal(
    related.reason,
    "Frequently bought with products you viewed"
  );
  assert.deepEqual(
    result.recommendations.frequently_bought_together,
    []
  );
  assert.equal(result.profile.mode, "behavior");
  assert.equal(
    result.recommendations.personalized.find(
      (product) => product.product_id === 1
    ).score,
    0.55
  );
  assert.equal(
    result.recommendations.category_based[0].reason,
    "Based on your interest in Accessories"
  );
});

test("excludes every previously purchased product and keeps all scores normalized", () => {
  const result = buildRecommendationGroups({
    now: NOW,
    products: [
      makeProduct(1, { order_count: 2, total_quantity: 2 }),
      makeProduct(2, { order_count: 1, total_quantity: 2 }),
      makeProduct(3, { category: "Audio", order_count: 1, total_quantity: 1 }),
    ],
    events: [
      {
        product_id: 1,
        category: "Accessories",
        event_type: "ADD_TO_CART",
        interaction_days: 1,
        last_interaction: RECENT,
      },
    ],
    purchases: [
      {
        product_id: 1,
        category: "Accessories",
        order_count: 1,
        total_quantity: 1,
        last_purchase: RECENT,
      },
    ],
    coPurchases: [
      {
        source_product_id: 1,
        related_product_id: 2,
        co_order_count: 1,
        source_order_count: 2,
      },
    ],
  });

  for (const group of Object.values(result.recommendations)) {
    assert.ok(group.every((product) => product.product_id !== 1));
    assert.ok(
      group.every((product) => product.score >= 0 && product.score <= 1)
    );
    assert.ok(group.every((product) => product.reason.length > 0));
  }

  assert.equal(result.profile.mode, "purchase_history");
  assert.equal(result.profile.purchased_product_count, 1);
  assert.equal(
    result.recommendations.frequently_bought_together[0].product_id,
    2
  );
});

test("uses actual product popularity for cold starts and a catalog fallback when needed", () => {
  const popularResult = buildRecommendationGroups({
    now: NOW,
    products: [
      makeProduct(1, { order_count: 4, total_quantity: 6 }),
      makeProduct(2),
    ],
  });

  assert.equal(popularResult.profile.mode, "cold_start");
  assert.deepEqual(popularResult.recommendations.personalized, []);
  assert.deepEqual(popularResult.recommendations.category_based, []);
  assert.deepEqual(
    popularResult.recommendations.popular.map((product) => product.product_id),
    [1]
  );
  assert.equal(
    popularResult.recommendations.popular[0].reason,
    "Popular among customers"
  );

  const catalogFallback = buildRecommendationGroups({
    now: NOW,
    products: [
      makeProduct(3, {
        rating: null,
        review_count: 0,
        order_count: 0,
        total_quantity: 0,
      }),
    ],
  });

  assert.equal(
    catalogFallback.recommendations.popular[0].reason,
    "Explore products in the BUYFLOW catalog"
  );
});
