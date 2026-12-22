const express = require("express");
const {
  createEvent,
  getEvents,
} = require("../controllers/eventsController");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();

router.use(requireAuth);

router.get("/test", (_request, response) => {
  return response.status(200).json({
    success: true,
    message: "Events route is working",
  });
});

router.post("/", createEvent);
router.get("/", getEvents);

module.exports = router;
