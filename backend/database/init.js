const fs = require("node:fs");
const path = require("node:path");
const bcrypt = require("bcryptjs");
const { randomBytes } = require("node:crypto");
const { Client } = require("pg");
const dotenv = require("dotenv");

dotenv.config({ path: path.resolve(__dirname, "..", ".env") });

const databaseName = "buyflow_db";
const port = Number(process.env.DB_PORT) || 5432;

function getConnectionSettings(database) {
  const requiredVariables = ["DB_HOST", "DB_NAME", "DB_USER", "DB_PASSWORD"];
  const missingVariables = requiredVariables.filter(
    (variable) => !process.env[variable]
  );

  if (missingVariables.length > 0) {
    throw new Error(
      `Missing database settings: ${missingVariables.join(", ")}. ` +
        "Set them in backend/.env before initializing the database."
    );
  }

  if (process.env.DB_NAME !== databaseName) {
    throw new Error(
      `Set DB_NAME=${databaseName} in backend/.env before initializing.`
    );
  }

  return {
    host: process.env.DB_HOST,
    port,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database,
  };
}

async function applySqlFile(client, fileName) {
  const filePath = path.join(__dirname, fileName);
  const sql = fs.readFileSync(filePath, "utf8");

  await client.query(sql);
  console.log(`Applied ${fileName}.`);
}

async function migrateLegacyPasswords(client) {
  await client.query("UPDATE users SET email = LOWER(email)");

  const legacyPasswordColumn = await client.query(
    `SELECT 1
     FROM information_schema.columns
     WHERE table_schema = 'public'
       AND table_name = 'users'
       AND column_name = 'password'`
  );

  if (legacyPasswordColumn.rowCount > 0) {
    const users = await client.query(
      "SELECT id, password, password_hash FROM users"
    );

    for (const user of users.rows) {
      if (user.password_hash) {
        continue;
      }

      const passwordHash =
        typeof user.password === "string" && /^\$2[aby]\$/.test(user.password)
          ? user.password
          : await bcrypt.hash(
              user.password || randomBytes(32).toString("hex"),
              12
            );
      await client.query(
        "UPDATE users SET password_hash = $1 WHERE id = $2",
        [passwordHash, user.id]
      );
    }

    await client.query("ALTER TABLE users DROP COLUMN password");
    console.log("Migrated existing user password values to password_hash.");
  }

  await client.query(
    "ALTER TABLE users ALTER COLUMN password_hash SET NOT NULL"
  );
}

async function initializeDatabase() {
  const adminClient = new Client(getConnectionSettings("postgres"));

  try {
    await adminClient.connect();
    const databaseExists = await adminClient.query(
      "SELECT 1 FROM pg_database WHERE datname = $1",
      [databaseName]
    );

    if (databaseExists.rowCount === 0) {
      await adminClient.query(`CREATE DATABASE "${databaseName}"`);
      console.log(`Created database ${databaseName}.`);
    } else {
      console.log(`Database ${databaseName} already exists.`);
    }
  } finally {
    await adminClient.end();
  }

  const databaseClient = new Client(getConnectionSettings(databaseName));

  try {
    await databaseClient.connect();
    await applySqlFile(databaseClient, "schema.sql");
    await migrateLegacyPasswords(databaseClient);
    await applySqlFile(databaseClient, "seed.sql");
    console.log("BUYFLOW database initialization complete.");
  } finally {
    await databaseClient.end();
  }
}

initializeDatabase().catch((error) => {
  console.error(`Database initialization failed: ${error.message}`);
  process.exitCode = 1;
});
