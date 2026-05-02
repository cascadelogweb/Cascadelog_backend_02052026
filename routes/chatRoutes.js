const express = require('express');
const router = express.Router();
const chatController = require('../controllers/chatController');
const authenticateToken = require('../middleware/authMiddleware');

// All chat routes protected by authentication
router.get('/messages', authenticateToken, chatController.getMessages);
router.post('/send', authenticateToken, chatController.sendMessage);
router.put('/edit', authenticateToken, chatController.editMessage);
router.put('/admin/redact', authenticateToken, chatController.adminRedact);

module.exports = router;
