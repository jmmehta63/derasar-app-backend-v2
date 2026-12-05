const cron = require('node-cron');
const RecurringTransaction = require('../models/RecurringTransaction.model');
const Transaction = require('../models/Transaction.model');
const transactionController = require('../controllers/transaction.controller');
const recurringReceiptService = require('./recurring-receipt.service');
const gujaratiCalendar = require('./gujarati-calendar.service');

const addMonth = (date, months, dayOfMonth) => {
  const next = new Date(date);
  const targetMonth = next.getUTCMonth() + months;
  const targetYear = next.getUTCFullYear() + Math.floor(targetMonth / 12);
  const normalizedMonth = ((targetMonth % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(targetYear, normalizedMonth + 1, 0)).getUTCDate();
  next.setUTCFullYear(targetYear, normalizedMonth, Math.min(dayOfMonth, lastDay));
  return next;
};

const getNextRunAt = (date, frequency, dayOfMonth) => {
  const next = new Date(date);
  switch (frequency) {
    case 'daily':
      next.setUTCDate(next.getUTCDate() + 1);
      return next;
    case 'weekly':
      next.setUTCDate(next.getUTCDate() + 7);
      return next;
    case 'monthly':
      return addMonth(next, 1, dayOfMonth || next.getUTCDate());
    case 'yearly':
      return addMonth(next, 12, dayOfMonth || next.getUTCDate());
    case 'gujarati':
      throw new Error('Gujarati recurrence requires its selected masa, paksha, and tithi.');
    default:
      throw new Error(`Unsupported recurring transaction frequency: ${frequency}`);
  }
};

const getNextGujaratiRunAt = (date, gujaratiDate) =>
  gujaratiCalendar.getNextOccurrence(date, gujaratiDate);

let processing = false;

const sendPendingReceipts = async (now) => {
  try {
    const retryBefore = new Date(now.getTime() - 10 * 60 * 1000);
    const retryConditions = [
      { recurringReceiptStatus: 'Pending', recurringReceiptAttemptedAt: { $exists: false } },
      { recurringReceiptStatus: 'Pending', recurringReceiptAttemptedAt: { $lte: retryBefore } },
      { recurringReceiptStatus: 'Sending', recurringReceiptAttemptedAt: { $lte: retryBefore } }
    ];
    const receipts = await Transaction.find({
      recurringScheduleId: { $exists: true },
      $or: retryConditions
    }).sort({ transactionDate: 1 }).limit(100);

    for (const receipt of receipts) {
      const claim = await Transaction.findOneAndUpdate(
        { _id: receipt._id, $or: retryConditions },
        {
          $set: {
            recurringReceiptStatus: 'Sending',
            recurringReceiptAttemptedAt: now
          },
          $unset: { recurringReceiptError: 1 }
        },
        { new: true }
      );
      if (!claim) continue;

      try {
        await recurringReceiptService.sendPendingReceipt(claim);
        await Transaction.updateOne(
          { _id: claim._id, recurringReceiptStatus: 'Sending', recurringReceiptAttemptedAt: now },
          {
            $set: { recurringReceiptStatus: 'Sent' },
            $unset: { recurringReceiptAttemptedAt: 1, recurringReceiptError: 1 }
          }
        );
      } catch (error) {
        await Transaction.updateOne(
          { _id: claim._id, recurringReceiptStatus: 'Sending', recurringReceiptAttemptedAt: now },
          {
            $set: {
              recurringReceiptStatus: 'Pending',
              recurringReceiptError: String(error.message || error).slice(0, 1000)
            }
          }
        );
        console.error(
          `Unable to send pending receipt for transaction ${claim.transactionNumber}:`,
          error instanceof Error ? error.message : String(error)
        );
      }
    }
  } catch (error) {
    console.error('Unable to load pending recurring receipts.', error);
  }
};

const processDueTransactions = async () => {
  if (processing) return;
  processing = true;
  try {
    const now = new Date();
    await sendPendingReceipts(now);
    const schedules = await RecurringTransaction.find({
      isActive: true,
      nextRunAt: { $lte: now }
    }).sort({ nextRunAt: 1 });

    for (const schedule of schedules) {
      let occurrencesProcessed = 0;
      while (schedule.nextRunAt <= now && occurrencesProcessed < 100) {
        const occurrenceDate = new Date(schedule.nextRunAt);
        const transactionData = {
          ...schedule.transactionTemplate,
          transactionDate: occurrenceDate,
          recurringScheduleId: schedule._id,
          recurringOccurrenceDate: occurrenceDate,
          status: 'Pending',
          paymentMode: '',
          paidDate: undefined,
          createdBy: 'System',
          updatedBy: 'System',
          recurringReceiptStatus: 'Pending'
        };

        try {
          await transactionController.createTransactionRecord(transactionData);
        } catch (error) {
          if (error.code !== 11000 || !error.keyPattern?.recurringScheduleId) {
            console.error(`Unable to create recurring transaction for schedule ${schedule._id}.`, error);
            break;
          }
        }

        let nextRunAt;
        try {
          nextRunAt = schedule.frequency === 'gujarati'
            ? getNextGujaratiRunAt(occurrenceDate, schedule.gujaratiDate)
            : getNextRunAt(occurrenceDate, schedule.frequency, schedule.dayOfMonth);
        } catch (error) {
          console.error(`Unable to calculate the next run for recurring schedule ${schedule._id}.`, error);
          break;
        }
        const update = await RecurringTransaction.updateOne(
          { _id: schedule._id, nextRunAt: occurrenceDate },
          { $set: { nextRunAt } }
        );
        if (update.modifiedCount !== 1) break;

        schedule.nextRunAt = nextRunAt;
        occurrencesProcessed++;
      }
    }
    await sendPendingReceipts(new Date());
  } catch (error) {
    console.error('Unable to process recurring transactions.', error);
  } finally {
    processing = false;
  }
};

exports.startRecurringTransactionScheduler = () => {
  processDueTransactions();
  cron.schedule('* * * * *', processDueTransactions, { timezone: 'Asia/Kolkata' });
};
