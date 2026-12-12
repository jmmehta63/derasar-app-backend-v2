const User = require('../models/User.model');
const Member = require('../models/Member.model');
const jwt = require('jsonwebtoken');
const { getJwtSecret } = require('../config/jwt');
const { normalizePhone, phonePatternFor } = require('../utils/phone');

// Login
exports.login = async (req, res) => {
  try {
    const jwtSecret = getJwtSecret();
    const { username, password } = req.body;
    if (typeof username !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ error: 'Username and password are required.' });
    }
    
    // Find user
    let user = await User.findOne({ username: username.trim().toLowerCase() });
    if (!user) {
      const usernameDigits = normalizePhone(username);
      if (usernameDigits) {
        const matchingUsers = await User.find({
          role: 'Member',
          username: { $regex: phonePatternFor(usernameDigits) }
        }).limit(2);
        if (matchingUsers.length === 1) user = matchingUsers[0];
      }
    }
    
    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    
    // Check if user is active
    if (!user.isActive) {
      return res.status(401).json({ error: 'Account is inactive' });
    }

    if (user.role === 'Member' && user.mustSetPassword) {
      return res.status(403).json({ error: 'Use the WhatsApp setup link to create your password before signing in.' });
    }
    
    // Verify password
    const isMatch = await user.comparePassword(password);
    
    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    
    let memberId;
    if (user.role === 'Member') {
      const phoneDigits = normalizePhone(user.username);
      if (!phoneDigits) {
        return res.status(403).json({ error: 'This member account is not linked to a unique active member record.' });
      }

      const matchingMembers = await Member.find({
        phone: { $regex: phonePatternFor(phoneDigits) },
        isDeleted: { $ne: true },
        isActive: { $ne: false }
      }).select('_id').limit(2).lean();

      if (matchingMembers.length !== 1) {
        return res.status(403).json({ error: 'This member account is not linked to a unique active member record.' });
      }
      memberId = String(matchingMembers[0]._id);
    }

    // Update last login
    user.lastLogin = new Date();
    await user.save();
    
    // Generate JWT token
    const token = jwt.sign(
      {
        id: String(user._id),
        username: user.username,
        role: user.role,
        ...(memberId ? {
          memberId,
          tokenVersion: Number.isInteger(user.tokenVersion) ? user.tokenVersion : 0
        } : {})
      },
      jwtSecret,
      { expiresIn: '24h' }
    );
    
    res.status(200).json({
      token,
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        role: user.role
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// Register
exports.register = async (req, res) => {
  try {
    const { username, email, password, role } = req.body;

    if (role === 'Member') {
      return res.status(400).json({ error: 'Member accounts must be created with a WhatsApp setup link.' });
    }
    
    // Check if user already exists
    const duplicateFilters = [{ username }];
    if (typeof email === 'string' && email.trim()) duplicateFilters.push({ email });
    const existingUser = await User.findOne({ $or: duplicateFilters });
    
    if (existingUser) {
      return res.status(400).json({ error: 'Username or email already exists' });
    }
    
    // Create new user
    const user = new User({
      username,
      email,
      password,
      role: role || 'Viewer'
    });
    
    await user.save();
    
    res.status(201).json({
      message: 'User registered successfully',
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        role: user.role
      }
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

// Logout
exports.logout = async (req, res) => {
  try {
    // In a stateless JWT setup, logout is handled client-side
    // You could implement token blacklisting here if needed
    res.status(200).json({ message: 'Logged out successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};
