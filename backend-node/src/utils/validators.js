import crypto from 'crypto';
import mongoose from 'mongoose';

export const VALID_ROLES = ['patient', 'doctor', 'front_desk', 'queue_manager', 'admin'];
export const VALID_APPOINTMENT_STATUSES = [
  'pending',
  'confirmed',
  'in_queue',
  'in_consultation',
  'completed',
  'cancelled',
  'skipped',
  'rescheduled',
];
export const VALID_DOCTOR_STATUSES = ['on_duty', 'off_duty', 'in_consultation'];

export const isValidEmail = (email) =>
  typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

export const isValidPassword = (password) =>
  typeof password === 'string' && password.length >= 6;

export const isValidPhone = (phone) =>
  typeof phone === 'string' && /^[0-9\s\-+()]{7,20}$/.test(phone.trim());

export const isValidDate = (dateStr) => {
  if (typeof dateStr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const d = new Date(`${dateStr}T00:00:00.000Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === dateStr;
};

export const isValidTime = (timeStr) =>
  typeof timeStr === 'string' && /^([0-1][0-9]|2[0-3]):[0-5][0-9]$/.test(timeStr);

export const isValidTimeSlot = (slot) => {
  if (!slot || typeof slot !== 'object') return false;
  const { start, end } = slot;
  if (!isValidTime(start) || !isValidTime(end)) return false;
  return start < end;
};

export const isValidObjectId = (id) =>
  typeof id === 'string' && /^[a-fA-F0-9]{24}$/.test(id) && mongoose.Types.ObjectId.isValid(id);

export const sanitizeString = (input) =>
  String(input ?? '').replace(/<[^>]*>/g, '').trim();

export const sanitizeEmail = (email) =>
  String(email ?? '').trim().toLowerCase();

export const isValidRole = (role) => VALID_ROLES.includes(role);

export const isValidAppointmentStatus = (status) =>
  VALID_APPOINTMENT_STATUSES.includes(status);

export const dateToUtc = (dateStr) => new Date(`${dateStr}T00:00:00.000Z`);

export const formatUtcDate = (dateVal) => {
  const d = dateVal instanceof Date ? dateVal : new Date(dateVal);
  return d.toISOString().slice(0, 10);
};

export const todayUtcStr = () => new Date().toISOString().slice(0, 10);

export const generateSecurePassword = (bytes = 6) =>
  `pmml@${crypto.randomBytes(bytes).toString('hex')}`;

/**
 * jsonwebtoken treats numeric strings like "86400" as milliseconds (86.4s!).
 * Convert purely numeric strings to integer seconds so JWT_EXPIRY=86400 means 24h.
 */
export const parseJwtExpiry = (raw = '86400') => {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  const str = String(raw ?? '86400').trim();
  if (/^\d+$/.test(str)) return Number.parseInt(str, 10);
  return str || 86400;
};
