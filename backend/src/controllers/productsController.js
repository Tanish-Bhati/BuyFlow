const { pool } = require("../config/db");

async function getProducts(_request, response) {
  try {
    const result = await pool.query("SELECT * FROM products ORDER BY id ASC;");

    return response.status(200).json({
      success: true,
      data: result.rows,
    });
  } catch (error) {
    console.error("Failed to fetch products:", error.message);
    return response.status(500).json({
      success: false,
      message: "Failed to fetch products",
    });
  }
}

module.exports = { getProducts };
