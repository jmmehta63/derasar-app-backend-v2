const express = require('express');
const router = express.Router();
const memberController = require('../controllers/member.controller');
const { validateMember } = require('../validators/member.validator');
const { cacheResponse, invalidateCache } = require('../middleware/responseCache');
const { authenticateToken, requireRoles } = require('../middleware/auth.middleware');

const cacheMembers = cacheResponse('members');
const invalidateMembers = invalidateCache('members');
const invalidateDashboardSummary = invalidateCache('dashboard-summary');

router.use(authenticateToken, requireRoles('Admin', 'Accountant', 'Viewer'));

// GET all members
router.get('/', cacheMembers, memberController.getAllMembers);

// GET member directory select options
router.get('/directory-options', cacheMembers, memberController.getDirectoryOptions);

// GET single member by ID
router.get('/:id', cacheMembers, memberController.getMemberById);

// POST create new member
router.post('/', validateMember, invalidateMembers, invalidateDashboardSummary, memberController.createMember);

// PUT update member
router.put('/:id', validateMember, invalidateMembers, invalidateDashboardSummary, memberController.updateMember);

// DELETE member
router.delete('/:id', invalidateMembers, invalidateDashboardSummary, memberController.deleteMember);

// GET members by family name
router.get('/family/:familyName', cacheMembers, memberController.getMembersByFamily);

module.exports = router;
