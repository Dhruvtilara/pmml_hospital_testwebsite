import fs from 'fs';
import path from 'path';
import Doctor from '../models/Doctor.js';
import User from '../models/User.js';
import { assignBestDoctor } from '../services/doctorAssign.js';
import { getUploadDir } from '../middleware/upload.js';
import {
  VALID_DOCTOR_STATUSES,
  generateSecurePassword,
  isValidDate,
  isValidEmail,
  isValidObjectId,
  isValidTimeSlot,
  sanitizeEmail,
  sanitizeString,
  todayUtcStr,
} from '../utils/validators.js';

export const formatDoctor = (doc) => ({
  _id: String(doc._id),
  user_id: doc.user_id ? String(doc.user_id) : null,
  name: doc.name || '',
  specialization: doc.specialization || 'General Medicine',
  department: doc.department || 'General',
  status: doc.status || 'off_duty',
  certificates: (doc.certificates || []).map((c) => ({
    filename: c.filename || '',
    original_name: c.original_name || c.filename || '',
    verified: Boolean(c.verified),
    uploaded_at: c.uploaded_at ? new Date(c.uploaded_at).toISOString() : null,
  })),
  available_slots: (doc.available_slots || []).map((s) => ({
    start: s.start,
    end: s.end,
  })),
});

export const getDoctors = async (req, res) => {
  const doctors = await Doctor.find({}).sort({ name: 1 }).lean();
  res.json({ doctors: doctors.map(formatDoctor) });
};

export const getDoctorById = async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) {
    return res.status(422).json({ error: 'Invalid doctor ID' });
  }
  const doctor = await Doctor.findById(id).lean();
  if (!doctor) {
    return res.status(404).json({ error: 'Doctor not found' });
  }
  res.json({ doctor: formatDoctor(doctor) });
};

export const addDoctor = async (req, res) => {
  const name = sanitizeString(req.body?.name || '');
  const email = sanitizeEmail(req.body?.email || '');
  const specialization = sanitizeString(req.body?.specialization || req.body?.specialty || '');
  const department = sanitizeString(req.body?.department || '');

  let slots = [{ start: '09:00', end: '17:00' }];
  if (req.body?.available_slots) {
    try {
      const parsed =
        typeof req.body.available_slots === 'string'
          ? JSON.parse(req.body.available_slots)
          : req.body.available_slots;
      if (Array.isArray(parsed) && parsed.length > 0) {
        slots = parsed;
      }
    } catch {
      return res.status(422).json({ error: 'Invalid available_slots JSON' });
    }
  }

  if (!name || !email || !specialization || !department) {
    return res.status(422).json({ error: 'name, email, specialization, and department are required' });
  }
  if (!isValidEmail(email)) {
    return res.status(422).json({ error: 'Invalid email format' });
  }
  for (const s of slots) {
    if (!isValidTimeSlot(s)) {
      return res.status(422).json({ error: 'Each available_slot must have valid start and end times (start < end)' });
    }
  }

  const existing = await User.findOne({ email });
  if (existing) {
    return res.status(409).json({ error: 'Email already registered' });
  }

  const certificates = [];
  if (req.file) {
    certificates.push({
      filename: req.file.filename,
      original_name: path.basename(req.file.originalname),
      mime_type: req.file.mimetype,
      size: req.file.size,
      uploaded_at: new Date(),
      verified: false,
      verified_by: null,
      verified_at: null,
    });
  }

  const defaultPassword = generateSecurePassword();
  const user = await User.create({
    name,
    email,
    password: defaultPassword,
    role: 'doctor',
    is_active: true,
    documents: [],
  });

  const doctor = await Doctor.create({
    user_id: user._id,
    name,
    specialization,
    department,
    certificates,
    available_slots: slots,
    status: 'on_duty',
  });

  res.status(201).json({
    doctor: formatDoctor(doctor.toObject()),
    user_id: String(user._id),
    default_password: defaultPassword,
  });
};

export const updateDoctorProfile = async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) {
    return res.status(422).json({ error: 'Invalid doctor ID' });
  }

  const doctor = await Doctor.findById(id);
  if (!doctor) {
    return res.status(404).json({ error: 'Doctor not found' });
  }

  if (req.user.role === 'doctor' && String(doctor.user_id) !== req.user.sub) {
    return res.status(403).json({ error: 'Can only update your own profile' });
  }

  if (req.file) {
    doctor.certificates.push({
      filename: req.file.filename,
      original_name: path.basename(req.file.originalname),
      mime_type: req.file.mimetype,
      size: req.file.size,
      uploaded_at: new Date(),
      verified: false,
      verified_by: null,
      verified_at: null,
    });
    await doctor.save();
    return res.json({ doctor: formatDoctor(doctor.toObject()) });
  }

  if (req.body?.action === 'verify') {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Only admin can verify certificates' });
    }
    const certFilename = String(req.body.certificate_filename || '');
    if (!certFilename) {
      return res.status(422).json({ error: 'certificate_filename is required' });
    }
    const cert = doctor.certificates.find((c) => c.filename === certFilename);
    if (!cert) {
      return res.status(404).json({ error: 'Certificate not found' });
    }
    cert.verified = true;
    cert.verified_by = req.user.sub;
    cert.verified_at = new Date();
    await doctor.save();
    return res.json({ doctor: formatDoctor(doctor.toObject()) });
  }

  let updatedAny = false;
  if (req.body?.status) {
    if (!VALID_DOCTOR_STATUSES.includes(req.body.status)) {
      return res.status(422).json({ error: 'Invalid status' });
    }
    doctor.status = req.body.status;
    updatedAny = true;
  }
  if (req.body?.name) {
    doctor.name = sanitizeString(req.body.name);
    updatedAny = true;
  }
  if (req.body?.specialization) {
    doctor.specialization = sanitizeString(req.body.specialization);
    updatedAny = true;
  }
  if (req.body?.department) {
    doctor.department = sanitizeString(req.body.department);
    updatedAny = true;
  }
  if (Array.isArray(req.body?.available_slots)) {
    for (const s of req.body.available_slots) {
      if (!isValidTimeSlot(s)) {
        return res.status(422).json({ error: 'Invalid time slot in available_slots' });
      }
    }
    doctor.available_slots = req.body.available_slots;
    updatedAny = true;
  }

  if (!updatedAny) {
    return res.status(422).json({ error: 'No valid fields to update' });
  }

  await doctor.save();
  if (req.body?.name && doctor.user_id) {
    await User.updateOne({ _id: doctor.user_id }, { $set: { name: doctor.name } });
  }

  res.json({ doctor: formatDoctor(doctor.toObject()) });
};

export const assignDoctor = async (req, res) => {
  const problem = String(req.query.problem || '');
  const date = String(req.query.date || todayUtcStr()).trim();
  if (!isValidDate(date)) {
    return res.status(422).json({ error: 'Invalid date format' });
  }

  let timeSlot = null;
  if (req.query.start && req.query.end) {
    const candidate = { start: String(req.query.start), end: String(req.query.end) };
    if (isValidTimeSlot(candidate)) timeSlot = candidate;
  }

  const assigned = await assignBestDoctor(problem, date, timeSlot);
  if (!assigned) {
    return res.status(404).json({ error: 'No available doctor found' });
  }
  res.json(assigned);
};

export const serveUpload = async (req, res) => {
  const { filename } = req.params;
  const safe = path.basename(filename);
  if (safe !== filename || !/^[a-zA-Z0-9._-]+$/.test(safe)) {
    return res.status(422).json({ error: 'Invalid filename' });
  }

  if (req.user.role === 'doctor') {
    const doc = await Doctor.findOne({
      user_id: req.user.sub,
      'certificates.filename': safe,
    }).lean();
    if (!doc) {
      return res.status(403).json({ error: 'You can only view your own certificates' });
    }
  } else if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Only admins and owning doctors can view uploaded files' });
  }

  const filePath = path.join(getUploadDir(), safe);
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'File not found' });
  }

  res.sendFile(filePath);
};

export const deleteDoctor = async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) {
    return res.status(422).json({ error: 'Invalid doctor ID' });
  }

  const doctor = await Doctor.findById(id).lean();
  if (!doctor) {
    return res.status(404).json({ error: 'Doctor not found' });
  }

  const uploadDir = getUploadDir();
  for (const cert of doctor.certificates || []) {
    const filePath = path.join(uploadDir, path.basename(cert.filename || ''));
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  }

  await Doctor.deleteOne({ _id: doctor._id });
  if (doctor.user_id) {
    await User.deleteOne({ _id: doctor.user_id });
  }

  res.json({ message: 'Doctor and user account removed successfully' });
};
