import http from 'http';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../app.js';
import { initializeWebSocket } from '../websocket/server.js';
import User from '../models/User.js';
import Doctor from '../models/Doctor.js';
import Appointment from '../models/Appointment.js';
import Queue from '../models/Queue.js';
import { dateToUtc, todayUtcStr } from '../utils/validators.js';

dotenv.config();

const ensureUser = async (data) => {
  let user = await User.findOne({ email: data.email });
  if (!user) {
    user = await User.create({ is_active: true, documents: [], ...data });
  }
  return user;
};

async function seed() {
  await ensureUser({
    email: 'admin@pmml.local',
    password: 'admin123',
    name: 'Admin User',
    phone: '+1234567890',
    role: 'admin',
  });
  await ensureUser({
    email: 'staff@pmml.local',
    password: 'staff123',
    name: 'Front Desk Officer',
    phone: '+15550201',
    role: 'front_desk',
  });
  await ensureUser({
    email: 'manager@pmml.local',
    password: 'manager123',
    name: 'Queue Manager',
    phone: '+15550202',
    role: 'queue_manager',
  });
  const patient1 = await ensureUser({
    email: 'patient1@pmml.local',
    password: 'patient123',
    name: 'Rahul Mehta',
    phone: '+919876543210',
    role: 'patient',
  });
  await ensureUser({
    email: 'patient2@pmml.local',
    password: 'patient123',
    name: 'Sneha Kapoor',
    phone: '+919876543211',
    role: 'patient',
  });

  const doctorSeeds = [
    {
      email: 'doctor1@pmml.local',
      name: 'Dr. Sarah Johnson',
      phone: '+15550101',
      specialization: 'Cardiology',
      department: 'Cardiology Wing',
      license_number: 'MD-2024-001',
      available_slots: [{ start: '09:00', end: '17:00' }],
    },
    {
      email: 'doctor2@pmml.local',
      name: 'Dr. Michael Chen',
      phone: '+15550102',
      specialization: 'Neurology',
      department: 'Neurology Center',
      license_number: 'MD-2024-002',
      available_slots: [{ start: '09:00', end: '17:00' }],
    },
    {
      email: 'doctor3@pmml.local',
      name: 'Dr. Emma Brown',
      phone: '+15550103',
      specialization: 'Pediatrics',
      department: 'Pediatrics Ward',
      license_number: 'MD-2024-003',
      available_slots: [{ start: '09:00', end: '17:00' }],
    },
    {
      email: 'doctor4@pmml.local',
      name: 'Dr. Priya Patel',
      phone: '+15550104',
      specialization: 'General Medicine',
      department: 'OPD Block A',
      license_number: 'MD-2024-004',
      available_slots: [{ start: '09:00', end: '18:00' }],
    },
  ];

  let firstDoctor = null;
  for (const s of doctorSeeds) {
    const docUser = await ensureUser({
      email: s.email,
      password: 'doctor123',
      name: s.name,
      phone: s.phone,
      role: 'doctor',
    });
    const doc = await Doctor.create({
      user_id: docUser._id,
      name: s.name,
      specialization: s.specialization,
      department: s.department,
      license_number: s.license_number,
      certificates: [],
      available_slots: s.available_slots,
      status: 'on_duty',
    });
    if (!firstDoctor) firstDoctor = doc;
  }

  if (firstDoctor) {
    const todayUtc = dateToUtc(todayUtcStr());
    const appt = await Appointment.create({
      patient_id: patient1._id,
      patient_name: patient1.name,
      patient_phone: patient1.phone,
      booked_by: patient1._id,
      doctor_id: firstDoctor._id,
      appointment_number: 1,
      queue_position: 1,
      booking_type: 'online',
      problem_description: 'Routine chest checkup',
      appointment_date: todayUtc,
      time_slot: { start: '10:00', end: '10:30' },
      status: 'confirmed',
      confirmed_by_patient: true,
      confirmation_deadline: new Date(),
    });
    await Queue.create({
      doctor_id: firstDoctor._id,
      date: todayUtc,
      current_position: 0,
      total_active: 1,
      queue_list: [
        {
          position: 1,
          appointment_number: 1,
          appointment_id: appt._id,
          patient_id: patient1._id,
          patient_name: patient1.name,
          patient_phone: patient1.phone,
          problem_description: appt.problem_description,
          time_slot: appt.time_slot,
          booking_type: 'online',
          status: 'waiting',
        },
      ],
    });
  }
}

const mongod = await MongoMemoryServer.create();
await mongoose.connect(mongod.getUri(), { dbName: 'pmml_hospital' });
await seed();

const app = createApp();
const server = http.createServer(app);
const PORT = Number(process.env.PORT || 8000);
const WS_PORT = Number(process.env.WS_PORT || 8001);

initializeWebSocket(server, WS_PORT, PORT);

server.listen(PORT, '0.0.0.0', () => {
  console.log(`✓ In-memory MongoDB + Seeded DB ready`);
  console.log(`✓ API server listening on http://localhost:${PORT}`);
  console.log(`✓ WebSocket server listening on ws://localhost:${WS_PORT}`);
});
