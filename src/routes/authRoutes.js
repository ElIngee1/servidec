const express = require('express');
const router = express.Router();
const { loginUser, registerUser } = require('../controllers/userController');

// La función handler debe ser exactamente la variable importada
router.post('/login', loginUser);
router.post('/register', registerUser);

module.exports = router;