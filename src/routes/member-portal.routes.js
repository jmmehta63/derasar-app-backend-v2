const express = require('express');
const memberPortalController = require('../controllers/member-portal.controller');
const { authenticateToken, requireRoles } = require('../middleware/auth.middleware');

const router = express.Router();

router.use(authenticateToken, requireRoles('Member'));
router.get('/dashboard', memberPortalController.getDashboard);
router.get('/transactions', memberPortalController.getTransactions);

module.exports = router;
