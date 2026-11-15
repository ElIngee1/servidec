const express = require('express');
const router = express.Router();
// Importamos AMBAS funciones del controlador
const { getUsers, registerUser, loginUser } = require('../controllers/userController');

// Obtener usuarios (GET)
router.get('/', getUsers);

// Registrar usuario (POST)
router.post('/register', registerUser);
// Iniciar sesión (POST)
router.post('/login', loginUser);

module.exports = router;