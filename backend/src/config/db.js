const { Pool } = require("pg");

const pool = new Pool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT) || 5432,
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
});

pool.on("error", (error) => {
  console.error("Unexpected PostgreSQL pool error:", error.message);
});

async function connectToDatabase() {
  const requiredVariables = ["DB_HOST", "DB_NAME", "DB_USER", "DB_PASSWORD"];
  const missingVariables = requiredVariables.filter(
    (variable) => !process.env[variable]
  );

  if (missingVariables.length > 0) {
    throw new Error(
      `Missing database settings: ${missingVariables.join(", ")}. ` +
        "Copy .env.example to .env and set the PostgreSQL values."
    );
  }

  try {
    await pool.query("SELECT 1");
    console.log("PostgreSQL connection established.");
  } catch (error) {
    throw new Error(`PostgreSQL connection failed: ${error.message}`, {
      cause: error,
    });
  }
}

module.exports = { pool, connectToDatabase };
