const assert = require("node:assert/strict");
const test = require("node:test");
const { pool } = require("../config/db");
const { createOrder } = require("./ordersController");

const originalConnect = pool.connect;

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
  pool.connect = originalConnect;
});

test("successful orders record one authenticated purchase event transactionally", async () => {
  const statements = [];
  let purchaseEventParameters;
  const client = {
    async query(query, parameters) {
      const statement = query.replace(/\s+/g, " ").trim();
      statements.push(statement);
      if (statement.startsWith("SELECT id, price")) {
        return { rowCount: 1, rows: [{ id: 12, price: "100.00" }] };
      }
      if (statement.startsWith("INSERT INTO orders")) {
        return { rowCount: 1, rows: [{ id: 123 }] };
      }
      if (statement.startsWith("INSERT INTO customer_events")) {
        purchaseEventParameters = parameters;
        return {
          rowCount: 1,
          rows: [
            {
              id: 555,
              product_id: 12,
              event_type: "PURCHASE_COMPLETED",
              metadata: JSON.parse(parameters[2]),
              created_at: new Date("2026-11-30T00:00:00.000Z"),
            },
          ],
        };
      }
      return { rowCount: 1, rows: [] };
    },
    release() {},
  };
  pool.connect = async () => client;
  const response = createResponse();

  await createOrder(
    { user: { id: 42 }, body: { items: [{ product_id: 12, quantity: 1 }] } },
    response
  );

  const orderInsertIndex = statements.findIndex((statement) =>
    statement.startsWith("INSERT INTO orders")
  );
  const eventInsertIndex = statements.findIndex((statement) =>
    statement.startsWith("INSERT INTO customer_events")
  );
  const commitIndex = statements.indexOf("COMMIT");

  assert.equal(response.statusCode, 201);
  assert.ok(orderInsertIndex < eventInsertIndex);
  assert.ok(eventInsertIndex < commitIndex);
  assert.equal(purchaseEventParameters[0], 42);
  assert.equal(purchaseEventParameters[1], 12);
  assert.equal(JSON.parse(purchaseEventParameters[2]).order_id, 123);
  assert.equal(response.body.data.purchase_event.id, 555);
});

test("failed product validation never creates a purchase event", async () => {
  const statements = [];
  const client = {
    async query(query) {
      const statement = query.replace(/\s+/g, " ").trim();
      statements.push(statement);
      if (statement.startsWith("SELECT id, price")) {
        return { rowCount: 0, rows: [] };
      }
      return { rowCount: 0, rows: [] };
    },
    release() {},
  };
  pool.connect = async () => client;
  const response = createResponse();

  await createOrder(
    { user: { id: 42 }, body: { items: [{ product_id: 999, quantity: 1 }] } },
    response
  );

  assert.equal(response.statusCode, 400);
  assert.ok(statements.includes("ROLLBACK"));
  assert.equal(
    statements.some((statement) =>
      statement.startsWith("INSERT INTO customer_events")
    ),
    false
  );
});

test("purchase event failure rolls back the newly created order", async () => {
  const statements = [];
  const client = {
    async query(query) {
      const statement = query.replace(/\s+/g, " ").trim();
      statements.push(statement);
      if (statement.startsWith("SELECT id, price")) {
        return { rowCount: 1, rows: [{ id: 12, price: "100.00" }] };
      }
      if (statement.startsWith("INSERT INTO orders")) {
        return { rowCount: 1, rows: [{ id: 123 }] };
      }
      if (statement.startsWith("INSERT INTO customer_events")) {
        throw new Error("event storage unavailable");
      }
      return { rowCount: 1, rows: [] };
    },
    release() {},
  };
  pool.connect = async () => client;
  const response = createResponse();

  await createOrder(
    { user: { id: 42 }, body: { items: [{ product_id: 12, quantity: 1 }] } },
    response
  );

  assert.equal(response.statusCode, 500);
  assert.ok(statements.includes("ROLLBACK"));
  assert.equal(statements.includes("COMMIT"), false);
});
