const mongoose = require('mongoose');

const recurringTransactionSchema = new mongoose.Schema({
  frequency: {
    type: String,
    enum: ['daily', 'weekly', 'monthly', 'yearly', 'gujarati'],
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
  gujaratiDate: {
    masa: {
      type: String,
      enum: [
        'Chaitra', 'Vaishakha', 'Jyeshtha', 'Ashadha', 'Shravana', 'Bhadrapada',
        'Ashwin', 'Kartik', 'Margashirsha', 'Pausha', 'Magha', 'Phalguna'
      ]
    },
    paksha: {
      type: String,
      enum: ['Shukla Paksha', 'Krishna Paksha']
    },
    pakshaTithi: {
      type: Number,
      min: 1,
      max: 15
    }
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
