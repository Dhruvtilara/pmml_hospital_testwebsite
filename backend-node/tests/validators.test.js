import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import {
  generateSecurePassword,
  isValidAppointmentStatus,
  isValidDate,
  isValidEmail,
  isValidObjectId,
  isValidPassword,
  isValidPhone,
  isValidRole,
  isValidTime,
  isValidTimeSlot,
  parseJwtExpiry,
  sanitizeEmail,
  sanitizeString,
} from '../src/utils/validators.js';

describe('Validators & Security Helpers', () => {
  it('validates email addresses and sanitizes case/whitespace', () => {
    assert.equal(isValidEmail('patient@pmml.local'), true);
    assert.equal(isValidEmail('bad-email'), false);
    assert.equal(sanitizeEmail('  Admin@PMML.Local '), 'admin@pmml.local');
  });

  it('validates passwords, phones, dates, times, and ObjectIds', () => {
    assert.equal(isValidPassword('12345'), false);
    assert.equal(isValidPassword('secret123'), true);
    assert.equal(isValidPhone('+91 98765-43210'), true);
    assert.equal(isValidPhone('123'), false);
    assert.equal(isValidDate('2026-12-20'), true);
    assert.equal(isValidDate('2026-02-30'), false);
    assert.equal(isValidTime('09:30'), true);
    assert.equal(isValidTime('25:00'), false);
    assert.equal(isValidTimeSlot({ start: '09:00', end: '09:30' }), true);
    assert.equal(isValidTimeSlot({ start: '10:00', end: '09:30' }), false);
    assert.equal(isValidObjectId('507f1f77bcf86cd799439011'), true);
    assert.equal(isValidObjectId('not-an-id'), false);
  });

  it('validates roles and all unified appointment statuses', () => {
    for (const r of ['patient', 'doctor', 'front_desk', 'queue_manager', 'admin']) {
      assert.equal(isValidRole(r), true);
    }
    assert.equal(isValidRole('superuser'), false);

    for (const s of [
      'pending',
      'confirmed',
      'in_queue',
      'in_consultation',
      'completed',
      'cancelled',
      'skipped',
      'rescheduled',
    ]) {
      assert.equal(isValidAppointmentStatus(s), true);
    }
  });

  it('sanitizes HTML tags and generates secure non-predictable default passwords', () => {
    assert.equal(sanitizeString(' <b>Dr. Smith</b> '), 'Dr. Smith');
    const p1 = generateSecurePassword();
    const p2 = generateSecurePassword();
    assert.match(p1, /^pmml@[0-9a-f]{12}$/);
    assert.notEqual(p1, p2);
  });

  it('parses numeric JWT_EXPIRY strings as seconds (not ms)', () => {
    const parsed = parseJwtExpiry('86400');
    assert.equal(typeof parsed, 'number');
    assert.equal(parsed, 86400);

    const token = jwt.sign({ sub: '507f1f77bcf86cd799439011' }, 'test-secret', {
      expiresIn: parsed,
    });
    const decoded = jwt.verify(token, 'test-secret');
    assert.equal(decoded.exp - decoded.iat, 86400);
  });
});
