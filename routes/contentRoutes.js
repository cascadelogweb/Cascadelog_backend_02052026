const express = require("express");
const router = express.Router();
const authenticateSession = require("../middleware/authMiddleware");
const { getDailyChallenge, getBattles, getChallengeById } = require("../controllers/contentController");

router.get("/daily", authenticateSession, getDailyChallenge);
router.get("/battles", authenticateSession, getBattles);
router.get("/challenge/:id", authenticateSession, getChallengeById);

module.exports = router;
