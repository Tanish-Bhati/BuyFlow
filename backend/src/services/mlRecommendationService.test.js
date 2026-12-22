const assert = require("node:assert/strict");
const test = require("node:test");
const {
  MlServiceUnavailableError,
  getMlRecommendations,
  getMlServiceStatus,
} = require("./mlRecommendationService");

const originalFetch = global.fetch;
const originalServiceUrl = process.env.ML_SERVICE_URL;
const originalTimeout = process.env.ML_SERVICE_TIMEOUT_MS;

test.afterEach(() => {
  global.fetch = originalFetch;
  if (originalServiceUrl === undefined) {
    delete process.env.ML_SERVICE_URL;
  } else {
    process.env.ML_SERVICE_URL = originalServiceUrl;
  }
  if (originalTimeout === undefined) {
    delete process.env.ML_SERVICE_TIMEOUT_MS;
  } else {
    process.env.ML_SERVICE_TIMEOUT_MS = originalTimeout;
  }
});

test("requests recommendations only for the authenticated user ID", async () => {
  process.env.ML_SERVICE_URL = "http://127.0.0.1:8000";
  global.fetch = async (url, options) => {
    const requestUrl = new URL(url);
    assert.equal(requestUrl.pathname, "/recommendations/42");
    assert.equal(requestUrl.searchParams.get("user_id"), null);
    assert.equal(requestUrl.searchParams.get("top_k"), "10");
    assert.equal(options.headers.Accept, "application/json");
    return new Response(
      JSON.stringify({
        success: true,
        model: "item_based_collaborative_filtering",
        sparse_data_mode: false,
        recommendations: [
          {
            product_id: 9,
            score: 0.85,
            rank: 1,
            reason: "Similar customer interaction patterns.",
          },
        ],
      }),
      { status: 200, headers: { "content-type": "application/json" } }
    );
  };

  const result = await getMlRecommendations(42);

  assert.equal(result.recommendations[0].product_id, 9);
  assert.equal(result.model, "item_based_collaborative_filtering");
});

test("signals sparse model responses for baseline fallback", async () => {
  process.env.ML_SERVICE_URL = "http://127.0.0.1:8000";
  global.fetch = async () =>
    new Response(
      JSON.stringify({
        success: true,
        model: "item_based_collaborative_filtering",
        sparse_data_mode: true,
        recommendations: [],
      }),
      { status: 200, headers: { "content-type": "application/json" } }
    );

  await assert.rejects(getMlRecommendations(42), (error) => {
    assert.ok(error instanceof MlServiceUnavailableError);
    assert.equal(error.code, "sparse_data");
    return true;
  });
});

test("aborts an ML request that exceeds its configured timeout", async () => {
  process.env.ML_SERVICE_URL = "http://127.0.0.1:8000";
  process.env.ML_SERVICE_TIMEOUT_MS = "1";
  global.fetch = async (_url, { signal }) =>
    new Promise((_resolve, reject) => {
      signal.addEventListener(
        "abort",
        () => reject(new Error("aborted")),
        { once: true }
      );
    });

  await assert.rejects(getMlRecommendations(42), (error) => {
    assert.ok(error instanceof MlServiceUnavailableError);
    assert.equal(error.code, "timeout");
    return true;
  });
});

test("reports status from the Python model-status endpoint", async () => {
  process.env.ML_SERVICE_URL = "http://127.0.0.1:8000";
  global.fetch = async (url) => {
    assert.equal(new URL(url).pathname, "/status");
    return new Response(
      JSON.stringify({
        success: true,
        model: "item_based_collaborative_filtering",
        model_available: false,
        reason: "model_not_trained",
      }),
      { status: 200, headers: { "content-type": "application/json" } }
    );
  };

  const result = await getMlServiceStatus();

  assert.equal(result.model_available, false);
  assert.equal(result.reason, "model_not_trained");
});

test("rejects malformed model status responses", async () => {
  process.env.ML_SERVICE_URL = "http://127.0.0.1:8000";
  global.fetch = async () =>
    new Response(
      JSON.stringify({
        success: true,
        model: "item_based_collaborative_filtering",
      }),
      { status: 200, headers: { "content-type": "application/json" } }
    );

  await assert.rejects(getMlServiceStatus(), (error) => {
    assert.ok(error instanceof MlServiceUnavailableError);
    assert.equal(error.code, "invalid_status");
    return true;
  });
});
