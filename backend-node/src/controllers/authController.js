import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import Doctor from '../models/Doctor.js';
import { getJwtSecret } from '../middleware/auth.js';
import {
  isValidEmail,
  isValidPassword,
  isValidPhone,
  parseJwtExpiry,
  sanitizeEmail,
  sanitizeString,
} from '../utils/validators.js';

const makeToken = (user) =>
  jwt.sign(
    {
      sub: String(user._id),
      id: String(user._id),
      role: user.role,
      name: user.name,
    },
    getJwtSecret(),
    { expiresIn: parseJwtExpiry(process.env.JWT_EXPIRY) }
  );

export const register = async (req, res) => {
  const name = sanitizeString(req.body?.name || '');
  const email = sanitizeEmail(req.body?.email || '');
  const password = String(req.body?.password || '');
  const phone = sanitizeString(req.body?.phone || '');

  if (!name || !email || !password) {
    return res.status(422).json({ error: 'name, email, and password are required' });
  }
  if (!isValidEmail(email)) {
    return res.status(422).json({ error: 'Invalid email format' });
  }
  if (!isValidPassword(password)) {
    return res.status(422).json({ error: 'Password must be at least 6 characters' });
  }
  if (phone !== '' && !isValidPhone(phone)) {
    return res.status(422).json({ error: 'Invalid phone number format' });
  }

  const existingUser = await User.findOne({ email });
  if (existingUser) {
    return res.status(409).json({ error: 'Email already registered' });
  }

  // Public registration always creates a patient (prevents privilege escalation)
  const user = await User.create({
    name,
    email,
    password,
    phone,
    role: 'patient',
    is_active: true,
    documents: [],
  });

  const token = makeToken(user);

  res.status(201).json({
    token,
    user: {
      _id: String(user._id),
      name: user.name,
      email: user.email,
      phone: user.phone || '',
      role: user.role,
    },
  });
};

export const login = async (req, res) => {
  const email = sanitizeEmail(req.body?.email || '');
  const password = String(req.body?.password || '');

  if (!email || !password) {
    return res.status(422).json({ error: 'email and password are required' });
  }

  const user = await User.findOne({ email });
  if (!user || !(await user.comparePassword(password))) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }
  if (user.is_active === false) {
    return res.status(403).json({ error: 'Account is deactivated' });
  }

  const token = makeToken(user);

  res.json({
    token,
    user: {
      _id: String(user._id),
      name: user.name,
      email: user.email,
      phone: user.phone || '',
      role: user.role,
    },
  });
};

export const me = async (req, res) => {
  const user = await User.findById(req.user.sub).select('-password').lean();
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }
  res.json({
    _id: String(user._id),
    name: user.name,
    email: user.email,
    phone: user.phone || '',
    role: user.role,
    is_active: user.is_active !== false,
  });
};

export const updateProfile = async (req, res) => {
  const user = await User.findById(req.user.sub);
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }

  let changed = false;

  if (req.body?.name !== undefined) {
    const name = sanitizeString(req.body.name);
    if (!name) return res.status(422).json({ error: 'Name cannot be empty' });
    user.name = name;
    changed = true;
  }

  if (req.body?.phone !== undefined) {
    const phone = sanitizeString(req.body.phone);
    if (phone !== '' && !isValidPhone(phone)) {
      return res.status(422).json({ error: 'Invalid phone number format' });
    }
    user.phone = phone;
    changed = true;
  }

  if (req.body?.new_password) {
    const current = String(req.body.current_password || '');
    const newPass = String(req.body.new_password);
    if (!current || !(await user.comparePassword(current))) {
      return res.status(422).json({ error: 'Current password is incorrect' });
    }
    if (!isValidPassword(newPass)) {
      return res.status(422).json({ error: 'New password must be at least 6 characters' });
    }
    user.password = newPass;
    changed = true;
  }

  if (!changed) {
    return res.status(422).json({ error: 'No profile fields provided to update' });
  }

  await user.save();

  if (user.role === 'doctor') {
    await Doctor.updateOne({ user_id: user._id }, { $set: { name: user.name } });
  }

  res.json({
    user: {
      _id: String(user._id),
      name: user.name,
      email: user.email,
      phone: user.phone || '',
      role: user.role,
    },
  });
};
