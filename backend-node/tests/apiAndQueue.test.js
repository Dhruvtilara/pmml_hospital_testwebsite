import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'http';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import WebSocket from 'ws';

import { createApp } from '../src/app.js';
import { initializeWebSocket } from '../src/websocket/server.js';
import User from '../src/models/User.js';
import Doctor from '../src/models/Doctor.js';
import Appointment from '../src/models/Appointment.js';
import Queue from '../src/models/Queue.js';
import Notification from '../src/models/Notification.js';

const oid = () => new mongoose.Types.ObjectId();

// In-memory store backing Mongoose model calls for isolated integration testing
const store = {
  users: [],
  doctors: [],
  appointments: [],
  queues: [],
  notifications: [],
};

const matches = (doc, query = {}) =>
  Object.entries(query).every(([k, v]) => {
    const val = k.includes('.')
      ? k.split('.').reduce((acc, part) => (acc ? acc[part] : undefined), doc)
      : doc[k];

    if (v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date) && !(v instanceof mongoose.Types.ObjectId)) {
      if (Array.isArray(v.$in)) {
        return v.$in.some((item) => String(item) === String(val));
      }
    }
    if (val instanceof Date && v instanceof Date) return val.getTime() === v.getTime();
    if (v === null) return val === null || val === undefined;
    return String(val) === String(v);
  });

const makeQuery = (initialFn) => {
  let sortSpec = null;
  let limitCount = null;
  const exec = async () => {
    let res = initialFn();
    if (Array.isArray(res)) {
      if (sortSpec) {
        const entries = Object.entries(sortSpec);
        res = [...res].sort((a, b) => {
          for (const [k, dir] of entries) {
            const av = a[k] instanceof Date ? a[k].getTime() : a[k] ?? 0;
            const bv = b[k] instanceof Date ? b[k].getTime() : b[k] ?? 0;
            if (av !== bv) return (av > bv ? 1 : -1) * dir;
          }
          return 0;
        });
      }
      if (limitCount !== null) res = res.slice(0, limitCount);
    }
    return res;
  };
  const q = {
    sort(s) {
      sortSpec = s;
      return q;
    },
    limit(n) {
      limitCount = n;
      return q;
    },
    select() {
      return q;
    },
    lean() {
      return exec();
    },
    then(resolve, reject) {
      return exec().then(resolve, reject);
    },
  };
  return q;
};

const wrapDoc = (collection, raw) => {
  if (!raw) return null;
  return new Proxy(raw, {
    get(target, prop) {
      if (prop === 'toObject') return () => ({ ...target });
      if (prop === 'save') {
        return async () => {
          target.updated_at = new Date();
          return target;
        };
      }
      if (prop === 'comparePassword') {
        return async (candidate) => candidate === target._plainPassword || candidate === target.password;
      }
      return target[prop];
    },
    set(target, prop, value) {
      target[prop] = value;
      return true;
    },
  });
};

function installStoreMocks() {
  const bind = (Model, colName) => {
    Model.find = (q = {}) =>
      makeQuery(() => store[colName].filter((d) => matches(d, q)).map((d) => wrapDoc(colName, d)));
    Model.findOne = (q = {}) =>
      makeQuery(() => {
        const found = store[colName].filter((d) => matches(d, q));
        return found.length ? wrapDoc(colName, found[0]) : null;
      });
    Model.findById = (id) =>
      makeQuery(() => {
        const found = store[colName].find((d) => String(d._id) === String(id));
        return found ? wrapDoc(colName, found) : null;
      });
    Model.countDocuments = async (q = {}) => store[colName].filter((d) => matches(d, q)).length;
    Model.create = async (doc) => {
      const created = {
        _id: oid(),
        created_at: new Date(),
        updated_at: new Date(),
        ...doc,
      };
      if (colName === 'users') {
        created._plainPassword = doc.password;
      }
      store[colName].push(created);
      return wrapDoc(colName, created);
    };
    Model.prototype.save = async function () {
      const raw = this.toObject ? this.toObject() : { ...this };
      raw._id = raw._id || oid();
      store[colName].push(raw);
      return wrapDoc(colName, raw);
    };
    Model.updateOne = async (q, update, opts = {}) => {
      let target = store[colName].find((d) => matches(d, q));
      if (!target && opts.upsert) {
        target = { _id: oid(), ...q };
        store[colName].push(target);
      }
      if (!target) return { matchedCount: 0, modifiedCount: 0 };
      if (update.$set) Object.assign(target, update.$set);
      if (update.$push) {
        for (const [k, v] of Object.entries(update.$push)) {
          target[k] = target[k] || [];
          target[k].push(v);
        }
      }
      return { matchedCount: 1, modifiedCount: 1 };
    };
    Model.updateMany = async (q, update) => {
      let count = 0;
      for (const d of store[colName]) {
        if (matches(d, q)) {
          if (update.$set) Object.assign(d, update.$set);
          count++;
        }
      }
      return { modifiedCount: count };
    };
    Model.deleteOne = async (q) => {
      const idx = store[colName].findIndex((d) => matches(d, q));
      if (idx >= 0) store[colName].splice(idx, 1);
      return { deletedCount: idx >= 0 ? 1 : 0 };
    };
  };

  bind(User, 'users');
  bind(Doctor, 'doctors');
  bind(Appointment, 'appointments');
  bind(Queue, 'queues');
  bind(Notification, 'notifications');
}

describe('PMML Hospital Node API & WebSocket Integration', () => {
  let server;
  let baseUrl;
  let wsUrl;
  let wssList;

  const secret = 'test-jwt-secret';

  before(async () => {
    process.env.JWT_SECRET = secret;
    process.env.JWT_EXPIRY = '86400';
    installStoreMocks();

    const app = createApp();
    server = http.createServer(app);
    wssList = initializeWebSocket(server, null, null);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}/api`;
    wsUrl = `ws://127.0.0.1:${port}`;
  });

  after(async () => {
    for (const wss of wssList) wss.close();
    await new Promise((resolve) => server.close(resolve));
  });

  beforeEach(() => {
    store.users.length = 0;
    store.doctors.length = 0;
    store.appointments.length = 0;
    store.queues.length = 0;
    store.notifications.length = 0;
  });

  const signToken = (user) =>
    jwt.sign({ sub: String(user._id), id: String(user._id), role: user.role, name: user.name }, secret, {
      expiresIn: 86400,
    });

  it('prevents privilege escalation on /auth/register (ignores client role)', async () => {
    const res = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Attacker',
        email: 'attacker@pmml.local',
        password: 'password123',
        role: 'admin',
      }),
    });
    assert.equal(res.status, 201);
    const data = await res.json();
    assert.equal(data.user.role, 'patient');
  });

  it('allows public GET /doctors and rejects deactivated user tokens', async () => {
    const user = await User.create({
      name: 'Inactive Doc',
      email: 'inactive@pmml.local',
      password: 'password123',
      role: 'doctor',
      is_active: false,
    });
    await Doctor.create({
      user_id: user._id,
      name: 'Dr. Test',
      specialization: 'Cardiology',
      department: 'Heart',
      status: 'on_duty',
      available_slots: [{ start: '09:00', end: '17:00' }],
    });

    const pubRes = await fetch(`${baseUrl}/doctors`);
    assert.equal(pubRes.status, 200);
    const pubJson = await pubRes.json();
    assert.equal(pubJson.doctors.length, 1);

    const token = signToken(user);
    const meRes = await fetch(`${baseUrl}/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(meRes.status, 403);
  });

  it('runs complete booking -> queue advance -> skip -> reorder -> dashboard -> WS flow', async () => {
    const admin = await User.create({ name: 'Admin', email: 'a@pmml.local', password: 'x', role: 'admin', is_active: true });
    const docUser = await User.create({ name: 'Dr. Heart', email: 'd@pmml.local', password: 'x', role: 'doctor', is_active: true });
    const pat1 = await User.create({ name: 'Patient One', email: 'p1@pmml.local', password: 'x', role: 'patient', is_active: true });
    const pat2 = await User.create({ name: 'Patient Two', email: 'p2@pmml.local', password: 'x', role: 'patient', is_active: true });
    const pat3 = await User.create({ name: 'Patient Three', email: 'p3@pmml.local', password: 'x', role: 'patient', is_active: true });

    const docProfile = await Doctor.create({
      user_id: docUser._id,
      name: 'Dr. Heart',
      specialization: 'Cardiology',
      department: 'Cardiology Wing',
      status: 'on_duty',
      available_slots: [{ start: '09:00', end: '17:00' }],
    });

    const today = new Date().toISOString().slice(0, 10);
    const adminTok = signToken(admin);
    const docTok = signToken(docUser);
    const p1Tok = signToken(pat1);
    const p2Tok = signToken(pat2);
    const p3Tok = signToken(pat3);

    // Book 3 patients via auto-assign
    const bookFor = async (tok, problem, slot) => {
      const r = await fetch(`${baseUrl}/appointments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
        body: JSON.stringify({
          booking_type: 'online',
          problem_description: problem,
          appointment_date: today,
          time_slot: slot,
          doctor_id: null,
        }),
      });
      assert.equal(r.status, 201);
      return (await r.json()).appointment;
    };

    const a1 = await bookFor(p1Tok, 'chest pain 1', { start: '09:00', end: '09:30' });
    const a2 = await bookFor(p2Tok, 'chest pain 2', { start: '09:30', end: '10:00' });
    const a3 = await bookFor(p3Tok, 'chest pain 3', { start: '10:00', end: '10:30' });

    assert.equal(a1.queue_position, 1);
    assert.equal(a2.queue_position, 2);
    assert.equal(a3.queue_position, 3);

    // IDOR check: patient 2 cannot cancel or reschedule patient 1's appointment
    const idorCancel = await fetch(`${baseUrl}/appointments/${a1._id}/status`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${p2Tok}` },
      body: JSON.stringify({ status: 'cancelled' }),
    });
    assert.equal(idorCancel.status, 403);

    // Connect Patient 2 WebSocket and subscribe with JWT
    const ws = new WebSocket(wsUrl);
    const receivedEvents = [];
    await new Promise((resolve) => ws.on('open', resolve));
    ws.on('message', (raw) => receivedEvents.push(JSON.parse(String(raw))));
    ws.send(JSON.stringify({ event: 'subscribe', appointment_id: a2._id, token: p2Tok }));
    await new Promise((r) => setTimeout(r, 50));

    // Doctor starts queue from position 0 -> calls Patient 1 into consultation
    const next1 = await fetch(`${baseUrl}/queue/next`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${docTok}` },
      body: JSON.stringify({ doctor_id: String(docProfile._id), date: today }),
    });
    assert.equal(next1.status, 200);
    const next1Data = await next1.json();
    assert.equal(next1Data.current_position, 1);
    assert.equal(next1Data.next_patient.appointment_id, a1._id);

    await new Promise((r) => setTimeout(r, 50));
    assert.ok(receivedEvents.some((e) => e.event === 'queue.position' && e.position === 1));

    // Doctor skips Patient 2 (now at waiting #1) -> Patient 3 moves to #1, Patient 1 stays in_consultation
    const skipRes = await fetch(`${baseUrl}/queue/skip/${a2._id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${docTok}` },
      body: JSON.stringify({ reason: 'Not present' }),
    });
    assert.equal(skipRes.status, 200);

    const qRes = await fetch(`${baseUrl}/queue/${docProfile._id}?date=${today}`, {
      headers: { Authorization: `Bearer ${docTok}` },
    });
    const qJson = await qRes.json();
    assert.equal(qJson.current_position, 1);
    assert.equal(qJson.current_appointment.appointment_id, a1._id);
    assert.equal(qJson.total_active, 1);
    assert.equal(qJson.queue_list.find((i) => i.status === 'waiting').appointment_id, a3._id);

    // Doctor completes Patient 1 with consultation notes & calls Patient 3
    const next2 = await fetch(`${baseUrl}/queue/next`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${docTok}` },
      body: JSON.stringify({
        doctor_id: String(docProfile._id),
        date: today,
        consultation_notes: 'Normal ECG',
        prescription: 'Rest 3 days',
      }),
    });
    assert.equal(next2.status, 200);
    const next2Data = await next2.json();
    assert.equal(next2Data.next_patient.appointment_id, a3._id);

    // Admin Dashboard reflects accurate stats
    const dashRes = await fetch(`${baseUrl}/dashboard?date=${today}`, {
      headers: { Authorization: `Bearer ${adminTok}` },
    });
    assert.equal(dashRes.status, 200);
    const dash = await dashRes.json();
    assert.equal(dash.total_patients_today, 3);
    assert.equal(dash.completed_today, 1);

    ws.close();
  });
});
