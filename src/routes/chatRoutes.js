const express = require('express');
const router = express.Router();
const { checkAuth } = require('../middlewares/authMiddleware');
const { getMessages, sendMessage } = require('../controllers/chatController');

router.get('/:requestId', checkAuth, getMessages);
router.post('/:requestId', checkAuth, sendMessage);

module.exports = router;