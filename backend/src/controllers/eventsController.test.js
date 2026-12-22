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
  let queryParameters;
  pool.query = async (_query, parameters) => {
    queryParameters = parameters;
    return { rowCount: 1, rows: [] };
  };
  const response = createResponse();

  await createEvent(
    {
      user: { id: 42 },
      body: {
        user_id: 99,
        product_id: 12,
        event_type: "PRODUCT_VIEWED",
        metadata: { productName: "Catalog product" },
      },
    },
    response
  );

  assert.equal(response.statusCode, 201);
  assert.equal(queryParameters[0], 42);
  assert.equal(queryParameters[0] === 99, false);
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
