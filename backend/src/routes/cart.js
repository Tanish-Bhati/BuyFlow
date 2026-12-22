const express = require("express");
const {
  clearCart,
  getCart,
  saveCart,
} = require("../controllers/cartController");

const router = express.Router();

router.get("/", getCart);
router.put("/", saveCart);
router.delete("/", clearCart);

module.exports = router;
