require("dotenv").config();

const cors = require("cors");
const express = require("express");
const { connectToDatabase } = require("./config/db");
const analyticsRouter = require("./routes/analytics");
const authRouter = require("./routes/auth");
const cartRouter = require("./routes/cart");
const eventsRouter = require("./routes/events");
const ordersRouter = require("./routes/orders");
const productsRouter = require("./routes/products");
const recommendationsRouter = require("./routes/recommendations");

const app = express();
const port = Number(process.env.PORT) || 5000;
const allowedOrigin =
  process.env.FRONTEND_ORIGIN || "http://localhost:5173";

app.use(
  cors({
    origin: allowedOrigin,
    credentials: true,
  })
);
app.use(express.json());

app.get("/api/health", (_request, response) => {
  response.status(200).json({
    success: true,
    message: "BUYFLOW backend is running",
  });
});

app.use("/api/products", productsRouter);
app.use("/api/auth", authRouter);
app.use("/api/cart", require("./middleware/auth").requireAuth, cartRouter);
app.use("/api/orders", ordersRouter);
app.use("/api/events", eventsRouter);
app.use("/api/analytics", analyticsRouter);
app.use("/api/recommendations", recommendationsRouter);

app.use((_request, response) => {
  response.status(404).json({
    success: false,
    message: "Route not found",
  });
});

app.use((error, _request, response, next) => {
  if (response.headersSent) {
    return next(error);
  }

  if (error.type === "entity.parse.failed") {
    return response.status(400).json({
      success: false,
      message: "Invalid JSON request body",
    });
  }

  console.error("Request error:", error.message);
  return response.status(500).json({
    success: false,
    message: "Internal server error",
  });
});

async function startServer() {
  try {
    await connectToDatabase();
  } catch (error) {
    console.error(error.message);
    console.error(
      "The API will start, but database-backed features require a working PostgreSQL connection."
    );
  }

  app.listen(port, () => {
    console.log(`BUYFLOW backend listening on http://localhost:${port}`);
  });
}

startServer();
