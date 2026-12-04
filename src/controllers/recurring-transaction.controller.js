const RecurringTransaction = require('../models/RecurringTransaction.model');
const gujaratiCalendar = require('../services/gujarati-calendar.service');

const transactionFields = [
  'memberType',
  'memberId',
  'familyMemberName',
  'nonMemberName',
  'nonMemberPhone',
  'categoryItems',
  'category',
  'subCategory',
  'man',
  'manRate',
  'totalAmount',
  'transactionType',
  'otherDetails',
  'createdBy'
];

exports.createRecurringTransaction = async (req, res) => {
  try {
    const startDate = new Date(req.body.transactionDate || Date.now());
    if (!Number.isFinite(startDate.getTime())) {
      return res.status(400).json({ error: 'A valid transaction start date is required.' });
    }

    const transactionTemplate = Object.fromEntries(
      transactionFields
        .filter((field) => req.body[field] !== undefined)
        .map((field) => [field, req.body[field]])
    );
    transactionTemplate.status = 'Pending';
    transactionTemplate.paymentMode = '';

    const scheduleData = {
      frequency: req.recurringFrequency,
      transactionTemplate,
      nextRunAt: startDate,
      dayOfMonth: startDate.getUTCDate()
    };
    if (req.recurringFrequency === 'gujarati') {
      scheduleData.gujaratiDate = req.recurringGujaratiDate;
      scheduleData.nextRunAt = gujaratiCalendar.getFirstOccurrence(
        startDate,
        req.recurringGujaratiDate
      );
    }

    const schedule = await RecurringTransaction.create(scheduleData);

    res.status(201).json(schedule);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};
