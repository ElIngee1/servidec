const express = require('express');
const router = express.Router();
const { checkAuth } = require('../middlewares/authMiddleware');
const {
  getConnectUrl,
  oauthCallback,
  getMpStatus,
  createPreference,
  webhook
} = require('../controllers/mpController');

router.get('/connect-url', checkAuth, getConnectUrl);
router.get('/callback', oauthCallback);
router.get('/status', checkAuth, getMpStatus);
router.post('/create-preference', checkAuth, createPreference);
router.post('/webhook', webhook);

module.exports = router;