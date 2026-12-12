const express = require('express');
const router = express.Router();
const authController = require('../controllers/auth.controller');
const memberSetupController = require('../controllers/member-setup.controller');
const { authenticateToken, requireRoles } = require('../middleware/auth.middleware');

// POST login
router.post('/login', authController.login);
router.post('/member-setup-link', authenticateToken, requireRoles('Admin'), memberSetupController.createSetupLink);
router.post('/complete-member-setup', memberSetupController.completeSetup);

// POST register
router.post('/register', authenticateToken, requireRoles('Admin'), authController.register);

// POST logout
router.post('/logout', authController.logout);

module.exports = router;
