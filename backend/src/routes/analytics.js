const express = require("express");
const {
  getMostViewed,
  getOverview,
  getTopCategories,
  getTopProducts,
} = require("../controllers/analyticsController");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();

router.use(requireAuth);

router.get("/test", (_request, response) => {
  return response.status(200).json({
    success: true,
    message: "Analytics route is working",
  });
});

router.get("/overview", getOverview);
router.get("/top-products", getTopProducts);
router.get("/top-categories", getTopCategories);
router.get("/most-viewed", getMostViewed);

module.exports = router;
