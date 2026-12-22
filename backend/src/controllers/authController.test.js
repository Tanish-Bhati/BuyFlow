const assert = require("node:assert/strict");
const test = require("node:test");
const bcrypt = require("bcryptjs");
const { pool } = require("../config/db");
const { updateProfile, changePassword } = require("./authController");

const originalQuery = pool.query;
const originalCompare = bcrypt.compare;
const originalHash = bcrypt.hash;

function createResponse() {
  return {
    statusCode: null,
    body: null,
    headers: {},
    status(statusCode) {
      this.statusCode = statusCode;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
    setHeader(name, value) {
      this.headers[name] = value;
    },
  };
}

test.afterEach(() => {
  pool.query = originalQuery;
  bcrypt.compare = originalCompare;
  bcrypt.hash = originalHash;
});

test("profile updates use the authenticated user and only return safe fields", async () => {
  let query;
  let parameters;
  pool.query = async (sql, values) => {
    query = sql;
    parameters = values;
    return {
      rowCount: 1,
      rows: [
        {
          id: 42,
          name: "Ada Lovelace",
          email: "ada@example.com",
          created_at: new Date("2026-01-01T00:00:00.000Z"),
          password_hash: "must-not-be-returned",
        },
      ],
    };
  };
  const response = createResponse();

  await updateProfile(
    {
      user: { id: 42 },
      body: { name: " Ada Lovelace ", email: " ADA@EXAMPLE.COM " },
    },
    response
  );

  assert.equal(response.statusCode, 200);
  assert.match(query, /WHERE id = \$3/);
  assert.deepEqual(parameters, ["Ada Lovelace", "ada@example.com", 42]);
  assert.deepEqual(response.body.data.user, {
    id: 42,
    name: "Ada Lovelace",
    email: "ada@example.com",
    created_at: new Date("2026-01-01T00:00:00.000Z"),
  });
  assert.equal(JSON.stringify(response.body).includes("password_hash"), false);
});

test("profile updates reject client-supplied ownership fields", async () => {
  let queryCalled = false;
  pool.query = async () => {
    queryCalled = true;
    return { rowCount: 0, rows: [] };
  };
  const response = createResponse();

  await updateProfile(
    {
      user: { id: 42 },
      body: { name: "Ada Lovelace", user_id: 7 },
    },
    response
  );

  assert.equal(response.statusCode, 400);
  assert.equal(queryCalled, false);
});

test("duplicate profile email returns a safe conflict response", async () => {
  pool.query = async () => {
    const error = new Error("duplicate key detail");
    error.code = "23505";
    throw error;
  };
  const response = createResponse();

  await updateProfile(
    { user: { id: 42 }, body: { email: "taken@example.com" } },
    response
  );

  assert.equal(response.statusCode, 409);
  assert.equal(
    response.body.message,
    "An account with this email already exists."
  );
  assert.equal(response.body.message.includes("duplicate key"), false);
});

test("incorrect current password does not update the stored hash", async () => {
  const statements = [];
  pool.query = async (query) => {
    statements.push(query);
    return {
      rowCount: 1,
      rows: [{ password_hash: "existing-hash" }],
    };
  };
  bcrypt.compare = async () => false;
  const response = createResponse();

  await changePassword(
    {
      user: { id: 42 },
      body: { currentPassword: "wrongpass1", newPassword: "newpass123" },
    },
    response
  );

  assert.equal(response.statusCode, 400);
  assert.equal(response.body.message, "Current password is incorrect.");
  assert.equal(statements.length, 1);
});

test("password changes hash the new password for the authenticated user", async () => {
  const statements = [];
  let updateParameters;
  let hashRounds;
  pool.query = async (query, parameters) => {
    statements.push(query);
    if (query.startsWith("SELECT password_hash")) {
      return { rowCount: 1, rows: [{ password_hash: "existing-hash" }] };
    }

    updateParameters = parameters;
    return { rowCount: 1, rows: [] };
  };
  bcrypt.compare = async () => true;
  bcrypt.hash = async (_password, rounds) => {
    hashRounds = rounds;
    return "new-password-hash";
  };
  const response = createResponse();

  await changePassword(
    {
      user: { id: 42 },
      body: { currentPassword: "oldpass123", newPassword: "newpass123" },
    },
    response
  );

  assert.equal(response.statusCode, 200);
  assert.equal(statements.length, 2);
  assert.deepEqual(updateParameters, ["new-password-hash", 42]);
  assert.equal(hashRounds, 12);
  assert.equal(JSON.stringify(response.body).includes("new-password-hash"), false);
});
