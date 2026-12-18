<?php

/**
 * MongoDB Initialization Script
 * Creates collections, indexes, and unified seed data matching all controllers.
 *
 * Usage: php backend/setup/init-db.php
 */

require_once __DIR__ . '/../vendor/autoload.php';
require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../helpers/Validator.php';

$cli = new \Symfony\Component\Console\Output\ConsoleOutput();

try {
    $cli->writeln("<info>🔧 Initializing PMML Hospital Database...</info>");

    $collections = ['users', 'appointments', 'doctors', 'queues', 'notifications', 'logs'];
    foreach ($collections as $name) {
        try {
            $db->createCollection($name);
            $cli->writeln("  ✓ Created collection: $name");
        } catch (\Exception $e) {
            if (str_contains($e->getMessage(), 'already exists')) {
                $cli->writeln("  ℹ Collection already exists: $name");
            } else {
                throw $e;
            }
        }
    }

    // Indexes matching actual queries
    $db->users->createIndex(['email' => 1], ['unique' => true]);
    $db->users->createIndex(['role' => 1]);

    $db->doctors->createIndex(['user_id' => 1], ['unique' => true]);
    $db->doctors->createIndex(['specialization' => 1]);
    $db->doctors->createIndex(['status' => 1]);

    $db->appointments->createIndex(['patient_id' => 1]);
    $db->appointments->createIndex(['doctor_id' => 1, 'appointment_date' => 1]);
    $db->appointments->createIndex(['appointment_date' => 1]);
    $db->appointments->createIndex(['status' => 1]);

    $db->queues->createIndex(['doctor_id' => 1, 'date' => 1], ['unique' => true]);
    $db->notifications->createIndex(['user_id' => 1, 'created_at' => -1]);
    $cli->writeln("  ✓ Created indexes");

    $now = new \MongoDB\BSON\UTCDateTime();

    // Helper: upsert user by email
    $ensureUser = function (array $data) use ($db, $now): \MongoDB\BSON\ObjectId {
        $existing = $db->users->findOne(['email' => $data['email']]);
        if ($existing) {
            return $existing['_id'];
        }
        $id = new \MongoDB\BSON\ObjectId();
        $db->users->insertOne(array_merge([
            '_id'        => $id,
            'is_active'  => true,
            'documents'  => [],
            'created_at' => $now,
            'updated_at' => $now,
        ], $data));
        return $id;
    };

    $ensureUser([
        'name'     => 'Admin User',
        'email'    => 'admin@pmml.local',
        'password' => password_hash('admin123', PASSWORD_BCRYPT),
        'phone'    => '+1234567890',
        'role'     => 'admin',
    ]);

    $ensureUser([
        'name'     => 'Front Desk Officer',
        'email'    => 'staff@pmml.local',
        'password' => password_hash('staff123', PASSWORD_BCRYPT),
        'phone'    => '+15550201',
        'role'     => 'front_desk',
    ]);

    $ensureUser([
        'name'     => 'Queue Manager',
        'email'    => 'manager@pmml.local',
        'password' => password_hash('manager123', PASSWORD_BCRYPT),
        'phone'    => '+15550202',
        'role'     => 'queue_manager',
    ]);

    $patient1Id = $ensureUser([
        'name'     => 'Rahul Mehta',
        'email'    => 'patient1@pmml.local',
        'password' => password_hash('patient123', PASSWORD_BCRYPT),
        'phone'    => '+919876543210',
        'role'     => 'patient',
    ]);

    $ensureUser([
        'name'     => 'Sneha Kapoor',
        'email'    => 'patient2@pmml.local',
        'password' => password_hash('patient123', PASSWORD_BCRYPT),
        'phone'    => '+919876543211',
        'role'     => 'patient',
    ]);

    $doctorSeeds = [
        [
            'name'           => 'Dr. Sarah Johnson',
            'email'          => 'doctor1@pmml.local',
            'phone'          => '+15550101',
            'specialization' => 'Cardiology',
            'department'     => 'Cardiology Wing',
            'license_number' => 'MD-2024-001',
            'available_slots'=> [['start' => '09:00', 'end' => '17:00']],
        ],
        [
            'name'           => 'Dr. Michael Chen',
            'email'          => 'doctor2@pmml.local',
            'phone'          => '+15550102',
            'specialization' => 'Neurology',
            'department'     => 'Neurology Center',
            'license_number' => 'MD-2024-002',
            'available_slots'=> [['start' => '09:00', 'end' => '17:00']],
        ],
        [
            'name'           => 'Dr. Emma Brown',
            'email'          => 'doctor3@pmml.local',
            'phone'          => '+15550103',
            'specialization' => 'Pediatrics',
            'department'     => 'Pediatrics Ward',
            'license_number' => 'MD-2024-003',
            'available_slots'=> [['start' => '09:00', 'end' => '17:00']],
        ],
        [
            'name'           => 'Dr. Priya Patel',
            'email'          => 'doctor4@pmml.local',
            'phone'          => '+15550104',
            'specialization' => 'General Medicine',
            'department'     => 'OPD Block A',
            'license_number' => 'MD-2024-004',
            'available_slots'=> [['start' => '09:00', 'end' => '18:00']],
        ],
    ];

    $firstDoctorId = null;
    foreach ($doctorSeeds as $dSeed) {
        $docUserId = $ensureUser([
            'name'     => $dSeed['name'],
            'email'    => $dSeed['email'],
            'password' => password_hash('doctor123', PASSWORD_BCRYPT),
            'phone'    => $dSeed['phone'],
            'role'     => 'doctor',
        ]);

        $existingProfile = $db->doctors->findOne(['user_id' => $docUserId]);
        if (!$existingProfile) {
            $docId = new \MongoDB\BSON\ObjectId();
            $db->doctors->insertOne([
                '_id'             => $docId,
                'user_id'         => $docUserId,
                'name'            => $dSeed['name'],
                'specialization'  => $dSeed['specialization'],
                'department'      => $dSeed['department'],
                'license_number'  => $dSeed['license_number'],
                'certificates'    => [],
                'available_slots' => $dSeed['available_slots'],
                'status'          => 'on_duty',
                'created_at'      => $now,
                'updated_at'      => $now,
            ]);
            if ($firstDoctorId === null) {
                $firstDoctorId = $docId;
            }
        } elseif ($firstDoctorId === null) {
            $firstDoctorId = $existingProfile['_id'];
        }
    }

    // Seed one sample appointment + queue entry for today if empty
    if ($db->appointments->countDocuments() === 0 && $firstDoctorId !== null) {
        $todayStr = date('Y-m-d');
        $todayUtc = Validator::dateToUtc($todayStr);
        $apptId   = new \MongoDB\BSON\ObjectId();

        $db->appointments->insertOne([
            '_id'                  => $apptId,
            'patient_id'           => $patient1Id,
            'patient_name'         => 'Rahul Mehta',
            'patient_phone'        => '+919876543210',
            'booked_by'            => $patient1Id,
            'doctor_id'            => $firstDoctorId,
            'appointment_number'   => 1,
            'queue_position'       => 1,
            'booking_type'         => 'online',
            'problem_description'  => 'Routine chest checkup',
            'appointment_date'     => $todayUtc,
            'time_slot'            => ['start' => '10:00', 'end' => '10:30'],
            'status'               => 'confirmed',
            'confirmed_by_patient' => true,
            'confirmation_deadline'=> $now,
            'skip_reason'          => null,
            'consultation_notes'   => null,
            'prescription'         => null,
            'notifications_sent'   => [],
            'created_at'           => $now,
            'updated_at'           => $now,
        ]);

        $db->queues->insertOne([
            'doctor_id'        => $firstDoctorId,
            'date'             => $todayUtc,
            'current_position' => 0,
            'total_active'     => 1,
            'queue_list'       => [[
                'position'            => 1,
                'appointment_number'  => 1,
                'appointment_id'      => $apptId,
                'patient_id'          => $patient1Id,
                'patient_name'        => 'Rahul Mehta',
                'patient_phone'       => '+919876543210',
                'problem_description' => 'Routine chest checkup',
                'time_slot'           => ['start' => '10:00', 'end' => '10:30'],
                'booking_type'        => 'online',
                'status'              => 'waiting',
            ]],
            'last_updated'     => $now,
        ]);
    }

    $cli->writeln("<info>✅ Database initialization complete!</info>");
    $cli->writeln("  Admin:       admin@pmml.local / admin123");
    $cli->writeln("  Doctors:     doctor1@pmml.local..doctor4@pmml.local / doctor123");
    $cli->writeln("  Front Desk:  staff@pmml.local / staff123");
    $cli->writeln("  Manager:     manager@pmml.local / manager123");
    $cli->writeln("  Patients:    patient1@pmml.local..patient2@pmml.local / patient123");
} catch (\Exception $e) {
    $cli->writeln("<error>❌ Error: " . $e->getMessage() . "</error>");
    exit(1);
}
