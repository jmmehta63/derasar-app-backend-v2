const express = require('express');
const router = express.Router();
const transactionController = require('../controllers/transaction.controller');
const { validateTransaction, validateTransactionUpdate } = require('../validators/transaction.validator');
const { cacheResponse, invalidateCache } = require('../middleware/responseCache');
const { authenticateToken, requireRoles } = require('../middleware/auth.middleware');

const cacheTransactions = cacheResponse('transactions');
const cacheDashboardSummary = cacheResponse('dashboard-summary');
const invalidateTransactions = invalidateCache('transactions');
const invalidateDashboardSummary = invalidateCache('dashboard-summary');

router.use(authenticateToken, requireRoles('Admin', 'Accountant', 'Viewer'));

// GET all transactions
router.get('/', cacheTransactions, transactionController.getAllTransactions);

// GET dashboard summary
router.get('/dashboard-summary', cacheDashboardSummary, transactionController.getDashboardSummary);

// GET next transaction number
router.get('/next-number/generate', cacheTransactions, transactionController.getNextTransactionNumber);

// GET unique non-members
router.get('/non-members/unique', cacheTransactions, transactionController.getUniqueNonMembers);

// GET single transaction by ID
router.get('/:id', cacheTransactions, transactionController.getTransactionById);

// POST create new transaction
router.post('/', validateTransaction, invalidateTransactions, invalidateDashboardSummary, transactionController.createTransaction);

// PUT update transaction
router.put('/:id', validateTransactionUpdate, invalidateTransactions, invalidateDashboardSummary, transactionController.updateTransaction);

// DELETE transaction
router.delete('/:id', invalidateTransactions, invalidateDashboardSummary, transactionController.deleteTransaction);

// GET transactions by member
router.get('/member/:memberId', cacheTransactions, transactionController.getTransactionsByMember);

// GET transactions by date range
router.get('/date-range/:startDate/:endDate', cacheTransactions, transactionController.getTransactionsByDateRange);

// GET transactions statistics
router.get('/stats/summary', cacheTransactions, transactionController.getTransactionStats);

module.exports = router;
