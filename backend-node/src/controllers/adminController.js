import fs from 'fs';
import path from 'path';
import User from '../models/User.js';
import Doctor from '../models/Doctor.js';
import { getUploadDir } from '../middleware/upload.js';
import {
  generateSecurePassword,
  isValidEmail,
  isValidObjectId,
  isValidRole,
  sanitizeEmail,
  sanitizeString,
} from '../utils/validators.js';

export const listUsers = async (req, res) => {
  const users = await User.find({}).sort({ created_at: -1 }).select('-password').lean();
  res.json({
    users: users.map((u) => ({
      _id: String(u._id),
      name: u.name || '',
      email: u.email || '',
      phone: u.phone || '',
      role: u.role || 'patient',
      is_active: u.is_active !== false,
      documents: (u.documents || []).map((d) => ({
        filename: d.filename || '',
        original_name: d.original_name || '',
        uploaded_at: d.uploaded_at ? new Date(d.uploaded_at).toISOString() : null,
      })),
    })),
  });
};

export const addUser = async (req, res) => {
  const name = sanitizeString(req.body?.name || '');
  const email = sanitizeEmail(req.body?.email || '');
  const role = String(req.body?.role || '').trim();
  const phone = sanitizeString(req.body?.phone || '');

  const allowedRoles = ['front_desk', 'queue_manager', 'admin'];
  if (!name || !email || !role || !allowedRoles.includes(role)) {
    return res.status(422).json({ error: 'name, email, and valid staff role required' });
  }
  if (!isValidEmail(email)) {
    return res.status(422).json({ error: 'Invalid email format' });
  }

  const existing = await User.findOne({ email });
  if (existing) {
    return res.status(409).json({ error: 'Email already registered' });
  }

  const documents = [];
  if (req.file) {
    documents.push({
      filename: req.file.filename,
      original_name: path.basename(req.file.originalname),
      mime_type: req.file.mimetype,
      size: req.file.size,
      uploaded_at: new Date(),
    });
  }

  const defaultPassword = generateSecurePassword();
  const user = await User.create({
    name,
    email,
    phone,
    password: defaultPassword,
    role,
    is_active: true,
    documents,
  });

  res.status(201).json({
    user: {
      _id: String(user._id),
      name: user.name,
      email: user.email,
      phone: user.phone || '',
      role: user.role,
      is_active: true,
      documents: documents.map((d) => ({
        filename: d.filename,
        original_name: d.original_name,
        uploaded_at: d.uploaded_at.toISOString(),
      })),
    },
    default_password: defaultPassword,
  });
};

export const updateUser = async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) {
    return res.status(422).json({ error: 'Invalid user ID' });
  }

  const user = await User.findById(id);
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }

  const hasRole = req.body?.role !== undefined;
  const hasActive = req.body?.is_active !== undefined;
  if (!hasRole && !hasActive) {
    return res.status(422).json({ error: 'Provide role or is_active to update' });
  }

  if (hasRole) {
    if (!isValidRole(req.body.role)) {
      return res.status(422).json({ error: 'Invalid role' });
    }
    user.role = req.body.role;
  }
  if (hasActive) {
    user.is_active = Boolean(req.body.is_active);
  }
  await user.save();

  if (hasRole && user.role === 'doctor') {
    const existingDoc = await Doctor.findOne({ user_id: user._id });
    if (!existingDoc) {
      await Doctor.create({
        user_id: user._id,
        name: user.name,
        specialization: sanitizeString(req.body?.specialization || 'General Medicine'),
        department: sanitizeString(req.body?.department || 'General'),
        certificates: [],
        available_slots: [{ start: '09:00', end: '17:00' }],
        status: 'on_duty',
      });
    }
  }

  res.json({
    user: {
      _id: String(user._id),
      name: user.name,
      email: user.email,
      phone: user.phone || '',
      role: user.role,
      is_active: user.is_active !== false,
    },
  });
};

export const deleteUser = async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) {
    return res.status(422).json({ error: 'Invalid user ID' });
  }
  if (req.user.sub === id) {
    return res.status(422).json({ error: 'Cannot delete your own admin account' });
  }

  const user = await User.findById(id).lean();
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }

  const uploadDir = getUploadDir();
  for (const doc of user.documents || []) {
    const filePath = path.join(uploadDir, path.basename(doc.filename || ''));
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  }

  const doctor = await Doctor.findOne({ user_id: user._id }).lean();
  if (doctor) {
    for (const cert of doctor.certificates || []) {
      const filePath = path.join(uploadDir, path.basename(cert.filename || ''));
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    }
    await Doctor.deleteOne({ _id: doctor._id });
  }

  await User.deleteOne({ _id: user._id });
  res.json({ message: 'User removed successfully' });
};
