const express = require('express');
const router = express.Router();
const { createService, getServices, updateService, deleteService } = require('../controllers/serviceController');
const { checkAuth } = require('../middlewares/authMiddleware');
const { authorizeRoles } = require('../middlewares/roleMiddleware');

router.get('/', getServices);
router.post('/', checkAuth, authorizeRoles('PROVIDER', 'ADMIN'), createService);
router.put('/:id', checkAuth, authorizeRoles('PROVIDER', 'ADMIN'), updateService);
router.delete('/:id', checkAuth, authorizeRoles('PROVIDER', 'ADMIN'), deleteService);

module.exports = router;