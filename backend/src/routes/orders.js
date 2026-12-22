const express = require("express");
const {
  createOrder,
  getOrders,
} = require("../controllers/ordersController");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();

router.use(requireAuth);

router.get("/test", (_request, response) => {
  return response.status(200).json({
    success: true,
    message: "Orders route is working",
  });
});

router.get("/", getOrders);
router.post("/", createOrder);

module.exports = router;
