<?php

class AppointmentController
{
    private $appointments;
    private $queues;
    private $doctors;
    private $users;
    private $db;

    public function __construct($db)
    {
        $this->db           = $db;
        $this->appointments = $db->appointments;
        $this->queues       = $db->queues;
        $this->doctors      = $db->doctors;
        $this->users        = $db->users;
    }

    // POST /api/appointments
    // Book online or walk-in. Auto-assigns doctor if none given.
    public function book(): void
    {
        $user = Auth::require(['patient', 'front_desk', 'queue_manager'], $this->db);
        $body = json_decode(file_get_contents('php://input'), true) ?? [];

        $bookingType        = ($body['booking_type'] ?? 'online') === 'walk_in' ? 'walk_in' : 'online';
        $problemDescription = Validator::sanitizeString((string) ($body['problem_description'] ?? $body['reason'] ?? ''));
        $appointmentDate    = trim((string) ($body['appointment_date'] ?? $body['date'] ?? ''));
        $timeSlot           = $body['time_slot'] ?? ['start' => '09:00', 'end' => '09:30'];
        $doctorId           = $body['doctor_id'] ?? null;

        if (!$appointmentDate || !$problemDescription) {
            ApiResponse::error('appointment_date and problem_description are required', 422);
        }
        if (!Validator::isValidDate($appointmentDate)) {
            ApiResponse::error('Invalid appointment_date format (expected YYYY-MM-DD)', 422);
        }
        $todayStr = date('Y-m-d');
        if ($appointmentDate < $todayStr) {
            ApiResponse::error('Cannot book appointments in the past', 422);
        }
        if (!Validator::isValidTimeSlot($timeSlot)) {
            ApiResponse::error('Invalid time_slot (start must be before end in HH:MM format)', 422);
        }

        // Resolve patient identity
        if ($user->role === 'patient') {
            $patientObjId = new MongoDB\BSON\ObjectId($user->sub);
            $patientDoc   = $this->users->findOne(['_id' => $patientObjId]);
            $patientName  = $patientDoc ? $patientDoc['name'] : $user->name;
            $patientPhone = $patientDoc['phone'] ?? '';
        } else {
            // Staff walk-in booking
            $reqPatientId = $body['patient_id'] ?? null;
            if ($reqPatientId && Validator::isValidObjectId((string) $reqPatientId)) {
                $patientObjId = new MongoDB\BSON\ObjectId((string) $reqPatientId);
                $patientDoc   = $this->users->findOne(['_id' => $patientObjId]);
                $patientName  = Validator::sanitizeString((string) ($body['patient_name'] ?? ($patientDoc['name'] ?? 'Walk-in Patient')));
                $patientPhone = Validator::sanitizeString((string) ($body['patient_phone'] ?? ($patientDoc['phone'] ?? '')));
            } else {
                $patientObjId = null;
                $patientName  = Validator::sanitizeString((string) ($body['patient_name'] ?? '')) ?: 'Walk-in Patient';
                $patientPhone = Validator::sanitizeString((string) ($body['patient_phone'] ?? ''));
            }
        }

        // Assign or validate doctor
        if (!$doctorId) {
            $assign   = new DoctorAssign($this->db);
            $assigned = $assign->assign($problemDescription, $appointmentDate, $timeSlot);
            if (!$assigned) {
                ApiResponse::notFound('No available on-duty doctor found for this problem');
            }
            $doctorId = $assigned['doctor_id'];
        } else {
            if (!Validator::isValidObjectId((string) $doctorId)) {
                ApiResponse::error('Invalid doctor_id format', 422);
            }
            $doctor = $this->doctors->findOne(['_id' => new MongoDB\BSON\ObjectId((string) $doctorId)]);
            if (!$doctor) {
                ApiResponse::notFound('Selected doctor not found');
            }
            if (($doctor['status'] ?? 'off_duty') === 'off_duty') {
                ApiResponse::error('Selected doctor is currently off duty', 422);
            }
            if ($bookingType === 'online' && !empty($doctor['available_slots'])) {
                $fits = false;
                foreach ($doctor['available_slots'] as $slot) {
                    if ($slot['start'] <= $timeSlot['start'] && $slot['end'] >= $timeSlot['end']) {
                        $fits = true;
                        break;
                    }
                }
                if (!$fits) {
                    ApiResponse::error('Selected time slot is outside the doctor\'s available hours', 422);
                }
            }
        }

        $doctorObjId = new MongoDB\BSON\ObjectId((string) $doctorId);
        $dateObj     = Validator::dateToUtc($appointmentDate);

        // Prevent duplicate active booking for the same patient + doctor + date + overlapping time slot
        if ($patientObjId !== null) {
            $dup = $this->appointments->findOne([
                'patient_id'       => $patientObjId,
                'doctor_id'        => $doctorObjId,
                'appointment_date' => $dateObj,
                'status'           => ['$in' => ['pending', 'confirmed', 'in_queue', 'in_consultation']],
                'time_slot.start'  => $timeSlot['start'],
                'time_slot.end'    => $timeSlot['end'],
            ]);
            if ($dup) {
                ApiResponse::conflict('You already have an active appointment in this slot with this doctor');
            }
        }

        // Compute sequential appointment_number and waiting queue_position
        $count = $this->appointments->countDocuments([
            'doctor_id'        => $doctorObjId,
            'appointment_date' => $dateObj,
        ]);
        $appointmentNumber = $count + 1;

        $waitingCount = $this->appointments->countDocuments([
            'doctor_id'        => $doctorObjId,
            'appointment_date' => $dateObj,
            'status'           => ['$in' => ['pending', 'confirmed', 'in_queue']],
        ]);
        $queuePosition = $waitingCount + 1;

        $slotStartDt = new DateTimeImmutable($appointmentDate . ' ' . $timeSlot['start'] . ':00', new DateTimeZone('UTC'));
        $deadlineTs  = $bookingType === 'walk_in'
            ? (time() + 3600)
            : max(time() + 900, $slotStartDt->getTimestamp() - 900);

        $now = new MongoDB\BSON\UTCDateTime();
        $doc = [
            'patient_id'            => $patientObjId,
            'patient_name'          => $patientName,
            'patient_phone'         => $patientPhone,
            'booked_by'             => new MongoDB\BSON\ObjectId($user->sub),
            'doctor_id'             => $doctorObjId,
            'appointment_number'    => $appointmentNumber,
            'queue_position'        => $queuePosition,
            'booking_type'          => $bookingType,
            'problem_description'   => $problemDescription,
            'appointment_date'      => $dateObj,
            'time_slot'             => ['start' => $timeSlot['start'], 'end' => $timeSlot['end']],
            'status'                => 'pending',
            'confirmed_by_patient'  => false,
            'confirmation_deadline' => new MongoDB\BSON\UTCDateTime($deadlineTs * 1000),
            'skip_reason'           => null,
            'consultation_notes'    => null,
            'prescription'          => null,
            'notifications_sent'    => [],
            'created_at'            => $now,
            'updated_at'            => $now,
        ];

        $result        = $this->appointments->insertOne($doc);
        $appointmentId = $result->getInsertedId();

        QueueService::reorderQueue($this->db, (string) $doctorId, $appointmentDate);
        QueueService::broadcastQueueUpdated($this->db, (string) $doctorId, $appointmentDate);

        $inserted = $this->appointments->findOne(['_id' => $appointmentId]);

        http_response_code(201);
        echo json_encode([
            'appointment' => $this->formatAppointment($inserted),
        ]);
    }

    // GET /api/appointments/my
    public function my(): void
    {
        $user = Auth::require(['patient'], $this->db);

        $cursor = $this->appointments->find(
            ['patient_id' => new MongoDB\BSON\ObjectId($user->sub)],
            ['sort' => ['appointment_date' => -1, 'created_at' => -1]]
        );

        $list = [];
        foreach ($cursor as $a) {
            $list[] = $this->formatAppointment($a);
        }

        echo json_encode(['appointments' => $list]);
    }

    // PUT /api/appointments/:id/status
    public function updateStatus(string $id): void
    {
        $user = Auth::verify($this->db);
        if (!Validator::isValidObjectId($id)) {
            ApiResponse::error('Invalid appointment ID', 422);
        }

        $body   = json_decode(file_get_contents('php://input'), true) ?? [];
        $status = (string) ($body['status'] ?? '');

        $allowed = ['confirmed', 'cancelled', 'skipped', 'completed', 'in_consultation'];
        if (!in_array($status, $allowed, true)) {
            ApiResponse::error('Invalid status. Allowed: ' . implode(', ', $allowed), 422);
        }

        $apptId = new MongoDB\BSON\ObjectId($id);
        $appt   = $this->appointments->findOne(['_id' => $apptId]);
        if (!$appt) {
            ApiResponse::notFound('Appointment not found');
        }

        if ($user->role === 'patient') {
            if (empty($appt['patient_id']) || (string) $appt['patient_id'] !== $user->sub) {
                ApiResponse::forbidden('Not your appointment');
            }
            if (!in_array($status, ['confirmed', 'cancelled'], true)) {
                ApiResponse::forbidden('Patients can only confirm or cancel their appointments');
            }
        } elseif ($user->role === 'doctor') {
            $doctorProfile = $this->doctors->findOne(['user_id' => new MongoDB\BSON\ObjectId($user->sub)]);
            if (!$doctorProfile || (string) $doctorProfile['_id'] !== (string) $appt['doctor_id']) {
                ApiResponse::forbidden('You can only update appointments assigned to you');
            }
        }

        if (in_array($appt['status'], ['completed', 'cancelled', 'rescheduled'], true)) {
            ApiResponse::error("Cannot change status of a {$appt['status']} appointment", 422);
        }

        $update = [
            'status'     => $status,
            'updated_at' => new MongoDB\BSON\UTCDateTime(),
        ];

        if ($status === 'confirmed') {
            $update['confirmed_by_patient'] = true;
        }
        if ($status === 'skipped' && isset($body['reason'])) {
            $update['skip_reason'] = Validator::sanitizeString((string) $body['reason']);
        }
        if (isset($body['consultation_notes'])) {
            $update['consultation_notes'] = Validator::sanitizeString((string) $body['consultation_notes']);
        }
        if (isset($body['prescription'])) {
            $update['prescription'] = Validator::sanitizeString((string) $body['prescription']);
        }

        $this->appointments->updateOne(['_id' => $apptId], ['$set' => $update]);

        $queueAffected = in_array($status, ['cancelled', 'skipped', 'completed', 'in_consultation'], true);
        if ($queueAffected) {
            $dateStr  = $appt['appointment_date']->toDateTime()->format('Y-m-d');
            $doctorId = (string) $appt['doctor_id'];
            QueueService::reorderQueue($this->db, $doctorId, $dateStr);
            QueueService::triggerNotifications($this->db, $doctorId, $dateStr);
            QueueService::broadcastQueueUpdated($this->db, $doctorId, $dateStr);

            if ($status === 'cancelled') {
                QueueService::broadcastToPatient($id, 'queue.cancelled', [
                    'appointment_id' => $id,
                    'message'        => 'Your appointment was cancelled.',
                ]);
                QueueService::saveNotification(
                    $this->db,
                    !empty($appt['patient_id']) ? (string) $appt['patient_id'] : null,
                    $id,
                    'queue.cancelled',
                    'Your appointment was cancelled.'
                );
            }
        }

        $updated = $this->appointments->findOne(['_id' => $apptId]);
        echo json_encode([
            'appointment'   => $this->formatAppointment($updated),
            'queue_updated' => $queueAffected,
        ]);
    }

    // PUT /api/appointments/:id/notes — Save doctor consultation notes & prescription.
    public function updateNotes(string $id): void
    {
        $user = Auth::require(['doctor', 'admin'], $this->db);
        if (!Validator::isValidObjectId($id)) {
            ApiResponse::error('Invalid appointment ID', 422);
        }

        $apptId = new MongoDB\BSON\ObjectId($id);
        $appt   = $this->appointments->findOne(['_id' => $apptId]);
        if (!$appt) {
            ApiResponse::notFound('Appointment not found');
        }

        if ($user->role === 'doctor') {
            $doctorProfile = $this->doctors->findOne(['user_id' => new MongoDB\BSON\ObjectId($user->sub)]);
            if (!$doctorProfile || (string) $doctorProfile['_id'] !== (string) $appt['doctor_id']) {
                ApiResponse::forbidden('You can only update notes for your own appointments');
            }
        }

        $body  = json_decode(file_get_contents('php://input'), true) ?? [];
        $notes = Validator::sanitizeString((string) ($body['consultation_notes'] ?? ''));
        $rx    = Validator::sanitizeString((string) ($body['prescription'] ?? ''));

        $this->appointments->updateOne(
            ['_id' => $apptId],
            ['$set' => [
                'consultation_notes' => $notes,
                'prescription'       => $rx,
                'updated_at'         => new MongoDB\BSON\UTCDateTime(),
            ]]
        );

        $updated = $this->appointments->findOne(['_id' => $apptId]);
        echo json_encode(['appointment' => $this->formatAppointment($updated)]);
    }

    // POST /api/appointments/reschedule
    public function reschedule(): void
    {
        $user = Auth::require(['patient', 'queue_manager', 'front_desk'], $this->db);
        $body = json_decode(file_get_contents('php://input'), true) ?? [];

        $oldId       = trim((string) ($body['appointment_id'] ?? $body['id'] ?? ''));
        $newDate     = trim((string) ($body['new_date'] ?? $body['date'] ?? ''));
        $newTimeSlot = $body['new_time_slot'] ?? ['start' => '09:00', 'end' => '09:30'];

        if (!$oldId || !$newDate || !$newTimeSlot) {
            ApiResponse::error('appointment_id, new_date, and new_time_slot are required', 422);
        }
        if (!Validator::isValidObjectId($oldId)) {
            ApiResponse::error('Invalid appointment_id', 422);
        }
        if (!Validator::isValidDate($newDate) || $newDate < date('Y-m-d')) {
            ApiResponse::error('new_date must be a valid date today or in the future', 422);
        }
        if (!Validator::isValidTimeSlot($newTimeSlot)) {
            ApiResponse::error('Invalid new_time_slot', 422);
        }

        $apptId = new MongoDB\BSON\ObjectId($oldId);
        $appt   = $this->appointments->findOne(['_id' => $apptId]);

        if (!$appt) {
            ApiResponse::notFound('Appointment not found');
        }
        if ($user->role === 'patient' && (empty($appt['patient_id']) || (string) $appt['patient_id'] !== $user->sub)) {
            ApiResponse::forbidden('Not your appointment');
        }
        if (in_array($appt['status'], ['completed', 'cancelled', 'rescheduled'], true)) {
            ApiResponse::error("Cannot reschedule a {$appt['status']} appointment", 422);
        }

        $this->appointments->updateOne(
            ['_id' => $apptId],
            ['$set' => ['status' => 'rescheduled', 'updated_at' => new MongoDB\BSON\UTCDateTime()]]
        );

        $oldDateStr = $appt['appointment_date']->toDateTime()->format('Y-m-d');
        $doctorId   = (string) $appt['doctor_id'];
        QueueService::reorderQueue($this->db, $doctorId, $oldDateStr);
        QueueService::broadcastQueueUpdated($this->db, $doctorId, $oldDateStr);

        $doctorObjId  = $appt['doctor_id'];
        $patientObjId = $appt['patient_id'] ?? null;
        $dateObj      = Validator::dateToUtc($newDate);

        $count = $this->appointments->countDocuments(['doctor_id' => $doctorObjId, 'appointment_date' => $dateObj]);
        $appointmentNumber = $count + 1;

        $waitingCount = $this->appointments->countDocuments([
            'doctor_id'        => $doctorObjId,
            'appointment_date' => $dateObj,
            'status'           => ['$in' => ['pending', 'confirmed', 'in_queue']],
        ]);
        $queuePosition = $waitingCount + 1;

        $slotStartDt = new DateTimeImmutable($newDate . ' ' . $newTimeSlot['start'] . ':00', new DateTimeZone('UTC'));
        $deadlineTs  = max(time() + 900, $slotStartDt->getTimestamp() - 900);
        $now         = new MongoDB\BSON\UTCDateTime();

        $newDoc = [
            'patient_id'            => $patientObjId,
            'patient_name'          => (string) ($appt['patient_name'] ?? 'Patient'),
            'patient_phone'         => (string) ($appt['patient_phone'] ?? ''),
            'booked_by'             => new MongoDB\BSON\ObjectId($user->sub),
            'doctor_id'             => $doctorObjId,
            'appointment_number'    => $appointmentNumber,
            'queue_position'        => $queuePosition,
            'booking_type'          => (string) ($appt['booking_type'] ?? 'online'),
            'problem_description'   => (string) ($appt['problem_description'] ?? ''),
            'appointment_date'      => $dateObj,
            'time_slot'             => ['start' => $newTimeSlot['start'], 'end' => $newTimeSlot['end']],
            'status'                => 'pending',
            'confirmed_by_patient'  => false,
            'confirmation_deadline' => new MongoDB\BSON\UTCDateTime($deadlineTs * 1000),
            'skip_reason'           => null,
            'consultation_notes'    => null,
            'prescription'          => null,
            'notifications_sent'    => [],
            'created_at'            => $now,
            'updated_at'            => $now,
        ];

        $newResult = $this->appointments->insertOne($newDoc);
        $newApptId = $newResult->getInsertedId();

        QueueService::reorderQueue($this->db, $doctorId, $newDate);
        QueueService::broadcastQueueUpdated($this->db, $doctorId, $newDate);

        $createdNew = $this->appointments->findOne(['_id' => $newApptId]);

        http_response_code(201);
        echo json_encode([
            'old_appointment_id' => $oldId,
            'new_appointment'    => $this->formatAppointment($createdNew),
        ]);
    }

    // GET /api/appointments/date/:date
    public function byDate(string $date): void
    {
        $user = Auth::require(['front_desk', 'queue_manager', 'admin', 'doctor'], $this->db);

        if (!Validator::isValidDate($date)) {
            ApiResponse::error('Invalid date format (expected YYYY-MM-DD)', 422);
        }

        $dateObj = Validator::dateToUtc($date);
        $filter  = ['appointment_date' => $dateObj];

        if ($user->role === 'doctor') {
            $doctorProfile = $this->doctors->findOne(['user_id' => new MongoDB\BSON\ObjectId($user->sub)]);
            if (!$doctorProfile) {
                echo json_encode(['appointments' => []]);
                return;
            }
            $filter['doctor_id'] = $doctorProfile['_id'];
        } else {
            $doctorId = $_GET['doctor_id'] ?? null;
            if ($doctorId) {
                if (!Validator::isValidObjectId($doctorId)) {
                    ApiResponse::error('Invalid doctor_id', 422);
                }
                $filter['doctor_id'] = new MongoDB\BSON\ObjectId($doctorId);
            }
        }

        $cursor = $this->appointments->find($filter, ['sort' => ['queue_position' => 1, 'appointment_number' => 1]]);

        $list = [];
        foreach ($cursor as $a) {
            $list[] = $this->formatAppointment($a);
        }

        echo json_encode(['appointments' => $list]);
    }

    private function formatAppointment($a): array
    {
        $doctorName = '';
        $doctorSpec = '';
        if (!empty($a['doctor_id'])) {
            $doc = $this->doctors->findOne(['_id' => $a['doctor_id']]);
            if ($doc) {
                $doctorName = $doc['name'] ?? '';
                $doctorSpec = $doc['specialization'] ?? '';
            }
        }

        $patientName  = $a['patient_name'] ?? '';
        $patientPhone = $a['patient_phone'] ?? '';
        if (!$patientName && !empty($a['patient_id'])) {
            $pat = $this->users->findOne(['_id' => $a['patient_id']]);
            if ($pat) {
                $patientName  = $pat['name'] ?? '';
                $patientPhone = $pat['phone'] ?? '';
            }
        }

        return [
            '_id'                  => (string) $a['_id'],
            'patient_id'           => !empty($a['patient_id']) ? (string) $a['patient_id'] : null,
            'patient_name'         => $patientName ?: 'Patient',
            'patient_phone'        => $patientPhone,
            'doctor_id'            => (string) $a['doctor_id'],
            'doctor_name'          => $doctorName,
            'doctor_specialization'=> $doctorSpec,
            'appointment_number'   => (int) ($a['appointment_number'] ?? 0),
            'queue_position'       => (int) ($a['queue_position'] ?? 0),
            'booking_type'         => $a['booking_type'] ?? 'online',
            'problem_description'  => $a['problem_description'] ?? '',
            'appointment_date'     => $a['appointment_date']->toDateTime()->format('Y-m-d'),
            'time_slot'            => isset($a['time_slot']) ? (array) $a['time_slot'] : ['start' => '', 'end' => ''],
            'status'               => $a['status'],
            'confirmed_by_patient' => (bool) ($a['confirmed_by_patient'] ?? false),
            'skip_reason'          => $a['skip_reason'] ?? null,
            'consultation_notes'   => $a['consultation_notes'] ?? null,
            'prescription'         => $a['prescription'] ?? null,
            'notifications_sent'   => isset($a['notifications_sent']) ? (array) $a['notifications_sent'] : [],
            'created_at'           => $a['created_at']->toDateTime()->format('c'),
        ];
    }
}
