const { createHash, randomBytes } = require('crypto');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const Member = require('../models/Member.model');
const User = require('../models/User.model');
const { normalizePhone, phonePatternFor } = require('../utils/phone');

const setupTokenHash = (token) => createHash('sha256').update(token).digest('hex');
const setupTokenLifetimeMs = 24 * 60 * 60 * 1000;

exports.createSetupLink = async (req, res, next) => {
  try {
    const { memberId } = req.body;
    if (typeof memberId !== 'string' || !mongoose.Types.ObjectId.isValid(memberId)) {
      return res.status(400).json({ error: 'A valid member ID is required.' });
    }

    const appUrl = process.env.CLIENT_APP_URL;
    if (!appUrl) {
      return res.status(500).json({ error: 'CLIENT_APP_URL must be configured on the server.' });
    }

    const member = await Member.findOne({
      _id: memberId,
      isDeleted: { $ne: true },
      isActive: { $ne: false }
    }).select('name phone').lean();

    if (!member) {
      return res.status(404).json({ error: 'Active member not found.' });
    }

    const phoneDigits = normalizePhone(member.phone);
    if (!phoneDigits) {
      return res.status(400).json({ error: 'This member does not have a valid phone number.' });
    }

    const matchingMembers = await Member.find({
      phone: { $regex: phonePatternFor(phoneDigits) },
      isDeleted: { $ne: true },
      isActive: { $ne: false }
    }).select('_id').limit(2).lean();

    if (matchingMembers.length !== 1 || String(matchingMembers[0]._id) !== String(member._id)) {
      return res.status(409).json({ error: 'This phone number must match exactly one active member record.' });
    }

    const matchingUsers = await User.find({
      username: { $regex: phonePatternFor(phoneDigits) }
    }).limit(2);

    if (matchingUsers.length > 1) {
      return res.status(409).json({ error: 'Multiple user accounts match this phone number. Resolve the duplicate accounts first.' });
    }

    let user = matchingUsers[0];
    if (user && (user.role !== 'Member' || !user.isActive)) {
      return res.status(409).json({ error: 'An inactive or non-member account already uses this phone number.' });
    }

    const token = randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + setupTokenLifetimeMs);
    const randomPassword = randomBytes(32).toString('hex');

    if (!user) {
      user = new User({
        username: phoneDigits,
        password: randomPassword,
        role: 'Member',
        mustSetPassword: true
      });
    } else {
      user.username = phoneDigits;
      user.password = randomPassword;
      user.mustSetPassword = true;
    }
    user.passwordSetupTokenHash = setupTokenHash(token);
    user.passwordSetupExpiresAt = expiresAt;
    await user.save();

    const setupUrl = new URL('/member/setup-password', appUrl);
    setupUrl.hash = `token=${token}`;
    const recipient = phoneDigits.length === 10 ? `91${phoneDigits}` : phoneDigits;
    const message = `Hello ${member.name}, set a password for your Derasar member account using this one-time link: ${setupUrl.toString()} It expires in 24 hours.`;
    const shareUrl = `https://wa.me/${recipient}?text=${encodeURIComponent(message)}`;

    return res.status(200).json({ shareUrl, expiresAt });
  } catch (error) {
    if (error && error.code === 11000) {
      return res.status(409).json({ error: 'A user account already exists for this phone number.' });
    }
    return next(error);
  }
};

exports.completeSetup = async (req, res, next) => {
  try {
    const { token, password } = req.body;
    if (typeof token !== 'string' || !token || typeof password !== 'string') {
      return res.status(400).json({ error: 'A setup link and password are required.' });
    }

    if (password.length < 12) {
      return res.status(400).json({ error: 'Password must be at least 12 characters long.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.findOneAndUpdate(
      {
        role: 'Member',
        isActive: true,
        mustSetPassword: true,
        passwordSetupTokenHash: setupTokenHash(token),
        passwordSetupExpiresAt: { $gt: new Date() }
      },
      {
        $set: { password: passwordHash, mustSetPassword: false },
        $unset: { passwordSetupTokenHash: 1, passwordSetupExpiresAt: 1 }
      },
      { new: true, runValidators: true }
    );

    if (!user) {
      return res.status(400).json({ error: 'This setup link is invalid, expired, or already used.' });
    }

    return res.status(200).json({ message: 'Password set successfully. You can now sign in.' });
  } catch (error) {
    return next(error);
  }
};
