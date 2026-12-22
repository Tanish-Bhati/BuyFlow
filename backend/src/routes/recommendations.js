const express = require("express");
const {
  getMLRecommendations,
  getMLStatus,
  getRecommendations,
} = require("../controllers/recommendationsController");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();

router.use(requireAuth);
router.get("/ml/status", getMLStatus);
router.get("/ml", getMLRecommendations);
router.get("/", getRecommendations);

module.exports = router;
