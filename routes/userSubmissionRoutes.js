const express = require("express");
const router = express.Router();
const multer = require("multer");
const { submitUserSolution, getUserSubmissions, getUserStats } = require("../controllers/userSubmissionController");
const authenticateSession = require("../middleware/authMiddleware");

const storage = multer.memoryStorage();
const upload = multer({
  storage: storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB
});

// Master Submission Route
router.post(
  "/submit",
  authenticateSession,
  upload.fields([{ name: "html" }, { name: "css" }, { name: "js" }]),
  submitUserSolution
);

// Fetch Route
router.get("/all", authenticateSession, getUserSubmissions);

// Stats Routes
router.get("/stats", authenticateSession, getUserStats);
router.get("/stats/:userId", getUserStats); // Public route for shareable profiles

module.exports = router;
