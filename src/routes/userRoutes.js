const express = require('express');
const router = express.Router();

const { getUsers, registerUser, loginUser } = require('../controllers/userController');

// Obtener usuarios 
router.get('/', getUsers);

// Registrar usuario 
router.post('/register', registerUser);
// Iniciar sesión 
router.post('/login', loginUser);

module.exports = router;