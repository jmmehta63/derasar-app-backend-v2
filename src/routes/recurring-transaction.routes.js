const express = require('express');
const { body, validationResult } = require('express-validator');
const recurringTransactionController = require('../controllers/recurring-transaction.controller');
const { validateTransaction } = require('../validators/transaction.validator');

const router = express.Router();

const prepareRecurringTransaction = (req, res, next) => {
  const { frequency, transaction, gujaratiDate } = req.body || {};
  if (!['daily', 'weekly', 'monthly', 'yearly', 'gujarati'].includes(frequency)) {
    return res.status(400).json({ error: 'Frequency must be daily, weekly, monthly, yearly, or gujarati.' });
  }
  if (!transaction || typeof transaction !== 'object' || Array.isArray(transaction)) {
    return res.status(400).json({ error: 'Transaction details are required.' });
  }

  req.recurringFrequency = frequency;
  req.recurringGujaratiDate = gujaratiDate;
  req.body = transaction;
  next();
};

const validateTransactionType = [
  body('transactionType').isIn(['IN', 'OUT']).withMessage('Invalid transaction type'),
  (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
    next();
  }
];

router.post(
  '/',
  prepareRecurringTransaction,
  validateTransaction,
  validateTransactionType,
  recurringTransactionController.createRecurringTransaction
);

module.exports = router;
