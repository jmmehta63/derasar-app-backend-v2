const mongoose = require('mongoose');
const Transaction = require('../models/Transaction.model');

const transactionFields = [
  'memberType',
  'memberId',
  'transactionNumber',
  'transactionDate',
  'totalAmount',
  'status',
  'transactionType',
  'category',
  'subCategory',
  'categoryItems',
  'man',
  'manRate',
  'paymentMode',
  'paidDate',
  'transactionReference',
  'familyMemberName',
  'otherDetails',
  'createdBy',
  'createdAt',
  'updatedBy',
  'updatedAt'
].join(' ');

const pageArguments = (req) => {
  const page = Number(req.query.page ?? 1);
  const limit = Number(req.query.limit ?? 10);
  if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 50) {
    return null;
  }
  return { page, limit };
};

const memberTransactionQuery = (memberId) => ({
  memberId: new mongoose.Types.ObjectId(memberId),
  isDeleted: { $ne: true }
});

const readTransactionPage = async (memberId, page, limit, member) => {
  const query = memberTransactionQuery(memberId);
  const [transactions, total] = await Promise.all([
    Transaction.find(query)
      .sort({ transactionDate: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .select(transactionFields)
      .populate('memberId', 'name phone address')
      .lean(),
    Transaction.countDocuments(query)
  ]);

  const memberDetails = {
    _id: String(member._id),
    name: member.name,
    phone: member.phone,
    address: member.address
  };
  const memberTransactions = transactions.map((transaction) => {
    const populatedMember = transaction.memberId && typeof transaction.memberId === 'object' &&
      transaction.memberId.name
      ? transaction.memberId
      : {};

    return {
      ...transaction,
      memberType: 'member',
      memberId: { ...memberDetails, ...populatedMember }
    };
  });

  return {
    transactions: memberTransactions,
    total,
    totalPages: Math.ceil(total / limit),
    currentPage: page
  };
};

exports.getDashboard = async (req, res) => {
  try {
    const memberId = req.user.memberId;
    const [summaryResult, transactionPage] = await Promise.all([
      Transaction.aggregate([
        { $match: memberTransactionQuery(memberId) },
        {
          $group: {
            _id: null,
            totalTransactions: { $sum: 1 },
            totalAmount: { $sum: '$totalAmount' },
            paidAmount: {
              $sum: {
                $cond: [{ $eq: ['$status', 'Paid'] }, '$totalAmount', 0]
              }
            },
            pendingAmount: {
              $sum: {
                $cond: [{ $eq: ['$status', 'Pending'] }, '$totalAmount', 0]
              }
            }
          }
        },
        { $project: { _id: 0 } }
      ]),
      readTransactionPage(memberId, 1, 10, req.member)
    ]);

    res.status(200).json({
      memberName: req.member.name,
      ...(summaryResult[0] || {
        totalTransactions: 0,
        totalAmount: 0,
        paidAmount: 0,
        pendingAmount: 0
      }),
      ...transactionPage
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.getTransactions = async (req, res) => {
  const paging = pageArguments(req);
  if (!paging) {
    return res.status(400).json({ error: 'Page must be positive and limit must be between 1 and 50.' });
  }

  try {
    const page = await readTransactionPage(req.user.memberId, paging.page, paging.limit, req.member);
    res.status(200).json(page);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};
