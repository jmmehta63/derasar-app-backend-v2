const Member = require('../models/Member.model');

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Get all members
exports.getAllMembers = async (req, res) => {
  try {
    const { search, city, state, isActive } = req.query;
    const page = Number(req.query.page ?? 1);
    const limit = Number(req.query.limit ?? 100);
    const sortFields = {
      name: 'name',
      phone: 'phone',
      city: 'city',
      state: 'state',
      status: 'isActive'
    };
    const requestedSort = req.query.sortBy;
    const sortField = Object.prototype.hasOwnProperty.call(sortFields, requestedSort)
      ? sortFields[requestedSort]
      : 'name';
    const sortDirection = req.query.sortDirection === 'descending' ? -1 : 1;

    if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 1000) {
      return res.status(400).json({ error: 'Page must be positive and limit must be between 1 and 1000.' });
    }

    const query = { isDeleted: { $ne: true } };

    if (search) {
      const searchPattern = new RegExp(escapeRegex(String(search).trim()), 'i');
      query.$or = [
        { name: searchPattern },
        { phone: searchPattern },
        { mobile: searchPattern },
        { mobileNumber: searchPattern },
        { mobileNo: searchPattern },
        { phoneNumber: searchPattern },
        { address: searchPattern },
        { city: searchPattern },
        { state: searchPattern },
        { status: searchPattern },
        { 'familyMembers.name': searchPattern }
      ];

      const normalizedSearch = String(search).trim().toLowerCase();
      if (normalizedSearch === 'active' || normalizedSearch === 'inactive') {
        query.$or.push({ isActive: normalizedSearch === 'active' });
      }
    }

    if (city) query.city = city;
    if (state) query.state = state;
    if (isActive !== undefined) query.isActive = isActive === 'true';

    const [members, count] = await Promise.all([
      Member.find(query)
        .sort({ [sortField]: sortDirection, _id: 1 })
        .limit(limit)
        .skip((page - 1) * limit)
        .lean(),
      Member.countDocuments(query)
    ]);

    res.status(200).json({
      members,
      totalPages: Math.ceil(count / limit),
      currentPage: page,
      total: count
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.getDirectoryOptions = async (req, res) => {
  try {
    const [options] = await Member.aggregate([
      { $match: { isDeleted: { $ne: true } } },
      {
        $facet: {
          states: [
            { $match: { state: { $type: 'string', $ne: '' } } },
            { $group: { _id: '$state' } },
            { $sort: { _id: 1 } },
            { $project: { _id: 0, value: '$_id' } }
          ],
          cities: [
            { $match: { city: { $type: 'string', $ne: '' }, state: { $type: 'string' } } },
            { $group: { _id: { city: '$city', state: '$state' } } },
            { $sort: { '_id.state': 1, '_id.city': 1 } },
            { $project: { _id: 0, city: '$_id.city', state: '$_id.state' } }
          ],
          relations: [
            { $unwind: '$familyMembers' },
            { $match: { 'familyMembers.relation': { $type: 'string', $ne: '' } } },
            { $group: { _id: '$familyMembers.relation' } },
            { $sort: { _id: 1 } },
            { $project: { _id: 0, value: '$_id' } }
          ]
        }
      }
    ]);

    res.status(200).json({
      states: (options?.states || []).map(({ value }) => value),
      cities: options?.cities || [],
      relations: (options?.relations || []).map(({ value }) => value)
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// Get member by ID
exports.getMemberById = async (req, res) => {
  try {
    const member = await Member.findOne({ _id: req.params.id, isDeleted: { $ne: true } });
    
    if (!member) {
      return res.status(404).json({ error: 'Member not found' });
    }
    
    res.status(200).json(member);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// Create new member
exports.createMember = async (req, res) => {
  try {
    const member = new Member(req.body);
    await member.save();
    
    res.status(201).json(member);
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({ error: 'Member already exists' });
    }
    res.status(400).json({ error: error.message });
  }
};

// Update member
exports.updateMember = async (req, res) => {
  try {
    const member = await Member.findByIdAndUpdate(
      req.params.id,
      { ...req.body, updatedBy: req.body.updatedBy || 'Admin' },
      { new: true, runValidators: true }
    );
    
    if (!member) {
      return res.status(404).json({ error: 'Member not found' });
    }
    
    res.status(200).json(member);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

// Delete member
exports.deleteMember = async (req, res) => {
  try {
    const member = await Member.findOneAndUpdate(
      { _id: req.params.id, isDeleted: { $ne: true } },
      { isDeleted: true, updatedBy: req.body?.updatedBy || 'Admin' },
      { new: true }
    );
    
    if (!member) {
      return res.status(404).json({ error: 'Member not found' });
    }
    
    res.status(200).json({ message: 'Member deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// Get members by family name
exports.getMembersByFamily = async (req, res) => {
  try {
    const members = await Member.find({ 
      name: { $regex: req.params.familyName, $options: 'i' },
      isDeleted: { $ne: true }
    }).sort({ name: 1 });
    
    res.status(200).json(members);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};
