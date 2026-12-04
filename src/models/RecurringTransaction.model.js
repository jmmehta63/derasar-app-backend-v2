const mongoose = require('mongoose');

const recurringTransactionSchema = new mongoose.Schema({
  frequency: {
    type: String,
    enum: ['daily', 'weekly', 'monthly', 'yearly'],
    required: true
  },
  transactionTemplate: {
    type: mongoose.Schema.Types.Mixed,
    required: true
  },
  nextRunAt: {
    type: Date,
    required: true,
    index: true
  },
  dayOfMonth: {
    type: Number,
    min: 1,
    max: 31
  },
  isActive: {
    type: Boolean,
    default: true,
    index: true
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('recurringtransactions', recurringTransactionSchema);
