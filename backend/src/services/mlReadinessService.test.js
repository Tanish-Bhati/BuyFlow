const assert = require("node:assert/strict");
const test = require("node:test");
const { buildDatasetReadiness } = require("./mlReadinessService");

function readinessRow(overrides = {}) {
  return {
    users: "20",
    products: "8",
    completed_orders: "0",
    users_with_purchases: "0",
    products_purchased: "0",
    users_with_interactions: "10",
    products_with_interactions: "5",
    unique_user_product_interactions: "30",
    total_interactions: "1000",
    total_weighted_interactions: "3500",
    users_with_multiple_products: "3",
    ...overrides,
  };
}

test("dataset readiness requires the unique interaction threshold", () => {
  const result = buildDatasetReadiness(
    readinessRow({ unique_user_product_interactions: "29" })
  );

  assert.equal(result.dataset_ready, false);
  assert.equal(result.dataset.total_interactions, 1000);
});

test("dataset is ready only when every collaborative-filtering threshold is met", () => {
  const result = buildDatasetReadiness(readinessRow());

  assert.equal(result.dataset_ready, true);
  assert.equal(result.dataset.unique_user_product_interactions, 30);
  assert.equal(result.dataset.users_with_multiple_products, 3);
  assert.equal(result.dataset.matrix_density, 0.6);
});
