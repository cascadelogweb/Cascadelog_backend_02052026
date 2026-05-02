const express = require("express");
const cors = require("cors");
require("dotenv").config();

// Import Routes
const authRoutes = require("./routes/authRoutes");
const submissionRoutes = require("./routes/submissionRoutes");
const cssBattleRoutes = require("./routes/cssBattleRoutes");
const adminRoutes = require("./routes/adminRoutes");
const contentRoutes = require("./routes/contentRoutes");
const userSubmissionRoutes = require("./routes/userSubmissionRoutes");
const chatRoutes = require("./routes/chatRoutes");

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json());

// Request Logging Middleware
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  next();
});

// Routes
// This prefixes all auth routes with /api
// e.g. /api/send-otp, /api/user-profile
app.use("/api", authRoutes);
app.use("/api/submissions", submissionRoutes); // Deprecated but kept for safety
app.use("/api/css-battles", cssBattleRoutes);   // Deprecated but kept for safety
app.use("/api/user-submissions", userSubmissionRoutes); 
app.use("/api/admin", adminRoutes);
app.use("/api/content", contentRoutes);
app.use("/api/chat", chatRoutes);

// Health Check
app.get("/", (req, res) => {
  res.send("CascadeLog Backend is Running!");
});

// Start Server
const server = app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});

// System Health Monitor (Heartbeat) - Ensures process persistence
setInterval(() => {
  const memUsage = process.memoryUsage();
  // Optional: console.log(`[HEARTBEAT] ${new Date().toISOString()} - RSS: ${(memUsage.rss / 1024 / 1024).toFixed(2)} MB`);
}, 600000); // 10 minutes
