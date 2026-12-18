import mongoose from 'mongoose';
import dotenv from 'dotenv';
import User from '../models/User.js';
import Doctor from '../models/Doctor.js';
import Appointment from '../models/Appointment.js';
import Queue from '../models/Queue.js';
import Notification from '../models/Notification.js';
import { dateToUtc, todayUtcStr } from '../utils/validators.js';

dotenv.config();

const ensureUser = async (data) => {
  let user = await User.findOne({ email: data.email });
  if (!user) {
    user = await User.create({
      is_active: true,
      documents: [],
      ...data,
    });
  }
  return user;
};

const initDB = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI, {
      dbName: process.env.MONGO_DB || 'pmml_hospital',
    });

    console.log('🔧 Initializing PMML Hospital Database (Node.js)...\n');

    await Promise.all([
      User.syncIndexes(),
      Doctor.syncIndexes(),
      Appointment.syncIndexes(),
      Queue.syncIndexes(),
      Notification.syncIndexes(),
    ]);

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
    for (const seed of doctorSeeds) {
      const docUser = await ensureUser({
        email: seed.email,
        password: 'doctor123',
        name: seed.name,
        phone: seed.phone,
        role: 'doctor',
      });

      let profile = await Doctor.findOne({ user_id: docUser._id });
      if (!profile) {
        profile = await Doctor.create({
          user_id: docUser._id,
          name: seed.name,
          specialization: seed.specialization,
          department: seed.department,
          license_number: seed.license_number,
          certificates: [],
          available_slots: seed.available_slots,
          status: 'on_duty',
        });
      }
      if (!firstDoctor) firstDoctor = profile;
    }

    const apptCount = await Appointment.countDocuments();
    if (apptCount === 0 && firstDoctor) {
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

    console.log('✅ Database initialization complete!');
    console.log('\n📋 Test Credentials:');
    console.log('  Admin:      admin@pmml.local / admin123');
    console.log('  Doctors:    doctor1@pmml.local..doctor4@pmml.local / doctor123');
    console.log('  Front Desk: staff@pmml.local / staff123');
    console.log('  Manager:    manager@pmml.local / manager123');
    console.log('  Patients:   patient1@pmml.local..patient2@pmml.local / patient123\n');

    process.exit(0);
  } catch (error) {
    console.error('✗ Error initializing database:', error.message);
    process.exit(1);
  }
};

initDB();
