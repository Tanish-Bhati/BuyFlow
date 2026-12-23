const assert = require("node:assert/strict");
const test = require("node:test");
const { pool } = require("../config/db");
const { createEvent, getEvents } = require("./eventsController");

const originalQuery = pool.query;

function createResponse() {
  return {
    statusCode: null,
    body: null,
    status(statusCode) {
      this.statusCode = statusCode;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

test.afterEach(() => {
  pool.query = originalQuery;
});

test("event creation derives ownership from the authenticated user", async () => {
  let queryText;
  let queryParameters;
  pool.query = async (query, parameters) => {
    queryText = query;
    queryParameters = parameters;
    return { rowCount: 1, rows: [] };
  };
  const response = createResponse();
  const idempotencyKey = "bbe1b862-9f35-4eb6-8a26-2574ef71a12f";

  await createEvent(
    {
      user: { id: 42 },
      body: {
        user_id: 99,
        product_id: 12,
        event_type: "PRODUCT_VIEWED",
        idempotency_key: idempotencyKey,
        metadata: { productName: "Catalog product" },
      },
    },
    response
  );

  assert.equal(response.statusCode, 201);
  assert.equal(queryParameters[0], 42);
  assert.equal(queryParameters[0] === 99, false);
  assert.equal(queryParameters[3], idempotencyKey);
  assert.match(queryText, /ON CONFLICT \(user_id, event_type, idempotency_key\)/);
});

test("event creation rejects malformed idempotency keys", async () => {
  let queryCalled = false;
  pool.query = async () => {
    queryCalled = true;
    return { rowCount: 1, rows: [] };
  };
  const response = createResponse();

  await createEvent(
    {
      user: { id: 42 },
      body: {
        product_id: 12,
        event_type: "PRODUCT_VIEWED",
        idempotency_key: "not-a-uuid",
      },
    },
    response
  );

  assert.equal(response.statusCode, 400);
  assert.equal(queryCalled, false);
});

test("purchase completion cannot be submitted through the client event API", async () => {
  let queryCalled = false;
  pool.query = async () => {
    queryCalled = true;
    return { rowCount: 1, rows: [] };
  };
  const response = createResponse();

  await createEvent(
    {
      user: { id: 42 },
      body: {
        product_id: 12,
        event_type: "PURCHASE_COMPLETED",
        metadata: { order_id: 123 },
      },
    },
    response
  );

  assert.equal(response.statusCode, 400);
  assert.equal(queryCalled, false);
});

test("journey reads use only the authenticated user's ID", async () => {
  let queryParameters;
  pool.query = async (query, parameters) => {
    assert.match(query, /WHERE ce\.user_id = \$1/);
    assert.match(query, /ce\.idempotency_key/);
    queryParameters = parameters;
    return { rows: [] };
  };
  const response = createResponse();

  await getEvents(
    { user: { id: 42 }, query: { user_id: 99 } },
    response
  );

  assert.equal(response.statusCode, 200);
  assert.deepEqual(queryParameters, [42]);
});
