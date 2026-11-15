const express = require('express');
const router = express.Router();
const {
  getCategories,
  createRequest,
  getMyRequests,
  updateRequestStatus
} = require('../controllers/requestController');
const { checkAuth } = require('../middlewares/authMiddleware');

// Categorías públicas
router.get('/categorias', getCategories);

// Solicitudes protegidas por token
router.post('/', checkAuth, createRequest);
router.get('/mis-solicitudes', checkAuth, getMyRequests);
router.patch('/:id/estado', checkAuth, updateRequestStatus);

module.exports = router;