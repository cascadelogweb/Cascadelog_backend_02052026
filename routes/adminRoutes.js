const express = require("express");
const router = express.Router();
const multer = require("multer");
const authenticateSession = require("../middleware/authMiddleware");
const { 
  getAllUsers, 
  deleteUser, 
  getGlobalActivity, 
  updateActivity, 
  deleteActivity, 
  toggleUserBlock, 
  toggleActivityVisibility,
  createAdminContent 
} = require("../controllers/adminController");

// Admin Role Guard
const isAdmin = (req, res, next) => {
    if (req.user && req.user.role?.toLowerCase() === 'admin') {
        next();
    } else {
        res.status(403).json({ error: "Access denied. Admins only." });
    }
};

// Configure Multer
const storage = multer.memoryStorage();
const upload = multer({
  storage: storage,
  limits: { fileSize: 2 * 1024 * 1024 }, // 2MB
});

// GET ROUTES
router.get("/users", authenticateSession, isAdmin, getAllUsers);
router.get("/activity", authenticateSession, isAdmin, getGlobalActivity);

// --- POST ROUTE: CREATE CONTENT ---
router.post(
  "/create-content", 
  authenticateSession, 
  isAdmin, 
  upload.fields([{ name: "html" }, { name: "css" }]), 
  createAdminContent
);

// PUT & DELETE ROUTES
router.put("/activity/:id", authenticateSession, isAdmin, upload.fields([{ name: "html" }, { name: "css" }, { name: "js" }]), updateActivity);
router.put("/activity-visibility/:id", authenticateSession, isAdmin, toggleActivityVisibility);
router.put("/user-block/:id", authenticateSession, isAdmin, toggleUserBlock);
router.delete("/activity/:id", authenticateSession, isAdmin, deleteActivity);
router.delete("/user/:id", authenticateSession, isAdmin, deleteUser);

module.exports = router;