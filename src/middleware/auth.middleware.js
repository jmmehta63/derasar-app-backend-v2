const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const Member = require('../models/Member.model');
const User = require('../models/User.model');
const { getJwtSecret } = require('../config/jwt');

exports.authenticateToken = async (req, res, next) => {
  const authorization = req.get('authorization');
  const tokenMatch = typeof authorization === 'string'
    ? authorization.match(/^Bearer\s+(.+)$/i)
    : null;

  if (!tokenMatch) {
    return res.status(401).json({ error: 'Authentication is required.' });
  }

  if (!process.env.JWT_SECRET) {
    return res.status(500).json({ error: 'Authentication is not configured on the server.' });
  }

  let claims;
  try {
    claims = jwt.verify(tokenMatch[1], getJwtSecret());
  } catch {
    return res.status(401).json({ error: 'The authentication token is invalid or expired.' });
  }

  if (
    !claims ||
    typeof claims !== 'object' ||
    typeof claims.id !== 'string' ||
    typeof claims.role !== 'string'
  ) {
    return res.status(401).json({ error: 'The authentication token is invalid.' });
  }

  req.user = claims;

  if (claims.role === 'Member') {
    if (!mongoose.Types.ObjectId.isValid(claims.memberId)) {
      return res.status(403).json({ error: 'This member account is not linked to a member record.' });
    }

    try {
      const account = await User.findById(claims.id)
        .select('role isActive mustSetPassword tokenVersion')
        .lean();
      if (!account || account.role !== 'Member' || !account.isActive) {
        return res.status(401).json({ error: 'This member account is inactive.' });
      }

      const tokenVersion = Number.isInteger(claims.tokenVersion) ? claims.tokenVersion : 0;
      const currentTokenVersion = Number.isInteger(account.tokenVersion) ? account.tokenVersion : 0;
      if (tokenVersion !== currentTokenVersion) {
        return res.status(401).json({ error: 'This session is no longer valid. Please sign in again.' });
      }
      if (account.mustSetPassword) {
        return res.status(403).json({ error: 'Set your password using the WhatsApp setup link before accessing the portal.' });
      }

      const member = await Member.findOne({
        _id: claims.memberId,
        isDeleted: { $ne: true },
        isActive: { $ne: false }
      }).select('_id name phone address').lean();

      if (!member) {
        return res.status(403).json({ error: 'This member account is inactive or no longer linked.' });
      }

      req.member = member;
    } catch (error) {
      return next(error);
    }
  }

  return next();
};

exports.requireRoles = (...roles) => (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication is required.' });
  }

  if (!roles.includes(req.user.role)) {
    return res.status(403).json({ error: 'You do not have permission to access this resource.' });
  }

  return next();
};
