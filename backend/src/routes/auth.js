const express = require("express");
const {
  getCurrentUser,
  login,
  logout,
  register,
  updateProfile,
  changePassword,
} = require("../controllers/authController");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();

router.post("/register", register);
router.post("/login", login);
router.get("/me", requireAuth, getCurrentUser);
router.patch("/profile", requireAuth, updateProfile);
router.patch("/password", requireAuth, changePassword);
router.post("/logout", logout);

module.exports = router;
