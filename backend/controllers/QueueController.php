<?php

class QueueController
{
    private $queues;
    private $appointments;
    private $doctors;
    private $db;

    public function __construct($db)
    {
        $this->db           = $db;
        $this->queues       = $db->queues;
        $this->appointments = $db->appointments;
        $this->doctors      = $db->doctors;
    }

    // GET /api/queue/:doctorId?date=YYYY-MM-DD
    public function getQueue(string $doctorId): void
    {
        $user = Auth::verify($this->db);

        if (!Validator::isValidObjectId($doctorId)) {
            ApiResponse::error('Invalid doctor ID', 422);
        }

        $today = trim((string) ($_GET['date'] ?? date('Y-m-d')));
        if (!Validator::isValidDate($today)) {
            ApiResponse::error('Invalid date format (expected YYYY-MM-DD)', 422);
        }
        $dateObj     = Validator::dateToUtc($today);
        $doctorObjId = new MongoDB\BSON\ObjectId($doctorId);

        $queue = $this->queues->findOne([
            'doctor_id' => $doctorObjId,
            'date'      => $dateObj,
        ]);

        if (!$queue) {
            echo json_encode([
                'doctor_id'           => $doctorId,
                'date'                => $today,
                'current_position'    => 0,
                'current_appointment' => null,
                'total_active'        => 0,
                'queue_list'          => [],
                'my_position'         => null,
            ]);
            return;
        }

        $list               = [];
        $currentAppointment = null;
        foreach ($queue['queue_list'] ?? [] as $item) {
            $entry = [
                'position'            => (int) ($item['position'] ?? 0),
                'appointment_number'  => (int) ($item['appointment_number'] ?? $item['position'] ?? 0),
                'appointment_id'      => (string) $item['appointment_id'],
                'patient_id'          => !empty($item['patient_id']) ? (string) $item['patient_id'] : null,
                'patient_name'        => $item['patient_name'] ?? 'Patient',
                'patient_phone'       => $item['patient_phone'] ?? '',
                'problem_description' => $item['problem_description'] ?? '',
                'time_slot'           => isset($item['time_slot']) ? (array) $item['time_slot'] : ['start' => '', 'end' => ''],
                'booking_type'        => $item['booking_type'] ?? 'online',
                'status'              => $item['status'] ?? 'waiting',
            ];
            if ($entry['status'] === 'in_consultation') {
                $currentAppointment = $entry;
            }
            $list[] = $entry;
        }

        $myPosition = null;
        if ($user->role === 'patient') {
            $myAppt = $this->appointments->findOne([
                'patient_id'       => new MongoDB\BSON\ObjectId($user->sub),
                'doctor_id'        => $doctorObjId,
                'appointment_date' => $dateObj,
                'status'           => ['$in' => ['pending', 'confirmed', 'in_queue', 'in_consultation']],
            ]);
            if ($myAppt) {
                $myPosition = $myAppt['status'] === 'in_consultation' ? 0 : (int) ($myAppt['queue_position'] ?? 0);
            }
        }

        echo json_encode([
            'doctor_id'           => $doctorId,
            'date'                => $today,
            'current_position'    => (int) ($queue['current_position'] ?? 0),
            'current_appointment' => $currentAppointment,
            'total_active'        => (int) ($queue['total_active'] ?? 0),
            'queue_list'          => $list,
            'my_position'         => $myPosition,
        ]);
    }

    // POST /api/queue/next — Complete active patient and call next waiting patient.
    public function next(): void
    {
        $user = Auth::require(['queue_manager', 'doctor', 'front_desk'], $this->db);
        $body = json_decode(file_get_contents('php://input'), true) ?? [];

        $doctorId = trim((string) ($body['doctor_id'] ?? $body['doctorId'] ?? ''));
        if (!$doctorId || !Validator::isValidObjectId($doctorId)) {
            ApiResponse::error('Valid doctor_id is required', 422);
        }

        $doctorObjId = new MongoDB\BSON\ObjectId($doctorId);
        if ($user->role === 'doctor') {
            $doctorProfile = $this->doctors->findOne(['user_id' => new MongoDB\BSON\ObjectId($user->sub)]);
            if (!$doctorProfile || (string) $doctorProfile['_id'] !== $doctorId) {
                ApiResponse::forbidden('You can only advance your own queue');
            }
        }

        $today = trim((string) ($body['date'] ?? date('Y-m-d')));
        if (!Validator::isValidDate($today)) {
            ApiResponse::error('Invalid date format', 422);
        }
        $dateObj = Validator::dateToUtc($today);

        $queue        = $this->queues->findOne(['doctor_id' => $doctorObjId, 'date' => $dateObj]);
        $prevPosition = $queue ? (int) ($queue['current_position'] ?? 0) : 0;

        // 1. Complete currently in-consultation patient (if any)
        $currentAppt = $this->appointments->findOne([
            'doctor_id'        => $doctorObjId,
            'appointment_date' => $dateObj,
            'status'           => 'in_consultation',
        ]);

        if ($currentAppt) {
            $completeFields = [
                'status'     => 'completed',
                'updated_at' => new MongoDB\BSON\UTCDateTime(),
            ];
            if (isset($body['consultation_notes'])) {
                $completeFields['consultation_notes'] = Validator::sanitizeString((string) $body['consultation_notes']);
            }
            if (isset($body['prescription'])) {
                $completeFields['prescription'] = Validator::sanitizeString((string) $body['prescription']);
            }
            $this->appointments->updateOne(['_id' => $currentAppt['_id']], ['$set' => $completeFields]);
        }

        // 2. Promote first waiting patient (sorted by queue_position, appointment_number)
        $nextAppt = $this->appointments->findOne(
            [
                'doctor_id'        => $doctorObjId,
                'appointment_date' => $dateObj,
                'status'           => ['$in' => ['pending', 'confirmed', 'in_queue']],
            ],
            ['sort' => ['queue_position' => 1, 'appointment_number' => 1]]
        );

        if (!$currentAppt && !$nextAppt) {
            ApiResponse::notFound('No active or waiting patients in queue');
        }

        $nextPatient = null;
        if ($nextAppt) {
            $this->appointments->updateOne(
                ['_id' => $nextAppt['_id']],
                ['$set' => [
                    'status'         => 'in_consultation',
                    'queue_position' => 0,
                    'updated_at'     => new MongoDB\BSON\UTCDateTime(),
                ]]
            );

            $nextPatient = [
                'appointment_id'     => (string) $nextAppt['_id'],
                'appointment_number' => (int) ($nextAppt['appointment_number'] ?? 1),
                'patient_id'         => !empty($nextAppt['patient_id']) ? (string) $nextAppt['patient_id'] : null,
                'patient_name'       => $nextAppt['patient_name'] ?? 'Patient',
            ];

            $turnMsg = "🔔 It's your turn! Please proceed to the doctor now.";
            QueueService::broadcastToPatient(
                (string) $nextAppt['_id'],
                'queue.your_turn',
                ['appointment_id' => (string) $nextAppt['_id'], 'message' => $turnMsg]
            );
            QueueService::saveNotification(
                $this->db,
                !empty($nextAppt['patient_id']) ? (string) $nextAppt['patient_id'] : null,
                (string) $nextAppt['_id'],
                'queue.your_turn',
                $turnMsg
            );
        }

        // 3. Reorder remaining waiting patients & sync queue document
        QueueService::reorderQueue($this->db, $doctorId, $today);
        QueueService::broadcastQueueUpdated($this->db, $doctorId, $today);
        QueueService::triggerNotifications($this->db, $doctorId, $today);

        $updatedQueue    = $this->queues->findOne(['doctor_id' => $doctorObjId, 'date' => $dateObj]);
        $currentPosition = $updatedQueue ? (int) ($updatedQueue['current_position'] ?? 0) : 0;

        echo json_encode([
            'previous_position' => $prevPosition,
            'current_position'  => $currentPosition,
            'next_patient'      => $nextPatient,
        ]);
    }

    // POST /api/queue/skip/:appointmentId
    public function skip(string $appointmentId): void
    {
        $user = Auth::require(['queue_manager', 'admin', 'doctor', 'front_desk'], $this->db);
        if (!Validator::isValidObjectId($appointmentId)) {
            ApiResponse::error('Invalid appointment ID', 422);
        }

        $body   = json_decode(file_get_contents('php://input'), true) ?? [];
        $reason = Validator::sanitizeString((string) ($body['reason'] ?? '')) ?: 'Skipped by staff';

        $apptId = new MongoDB\BSON\ObjectId($appointmentId);
        $appt   = $this->appointments->findOne(['_id' => $apptId]);

        if (!$appt) {
            ApiResponse::notFound('Appointment not found');
        }

        if ($user->role === 'doctor') {
            $doctorProfile = $this->doctors->findOne(['user_id' => new MongoDB\BSON\ObjectId($user->sub)]);
            if (!$doctorProfile || (string) $doctorProfile['_id'] !== (string) $appt['doctor_id']) {
                ApiResponse::forbidden('You can only skip patients in your own queue');
            }
        }

        if (in_array($appt['status'], ['completed', 'cancelled', 'rescheduled'], true)) {
            ApiResponse::error("Cannot skip an appointment that is already {$appt['status']}", 422);
        }

        $this->appointments->updateOne(
            ['_id' => $apptId],
            ['$set' => [
                'status'      => 'skipped',
                'skip_reason' => $reason,
                'updated_at'  => new MongoDB\BSON\UTCDateTime(),
            ]]
        );

        $skipMsg = "You were skipped ({$reason}). Please contact the front desk.";
        QueueService::broadcastToPatient(
            $appointmentId,
            'queue.skipped',
            ['appointment_id' => $appointmentId, 'reason' => $reason, 'message' => $skipMsg]
        );
        QueueService::saveNotification(
            $this->db,
            !empty($appt['patient_id']) ? (string) $appt['patient_id'] : null,
            $appointmentId,
            'queue.skipped',
            $skipMsg
        );

        $dateStr  = $appt['appointment_date']->toDateTime()->format('Y-m-d');
        $doctorId = (string) $appt['doctor_id'];

        QueueService::reorderQueue($this->db, $doctorId, $dateStr);
        QueueService::triggerNotifications($this->db, $doctorId, $dateStr);
        QueueService::broadcastQueueUpdated($this->db, $doctorId, $dateStr);

        echo json_encode([
            'skipped_appointment_id' => $appointmentId,
            'queue_reordered'        => true,
        ]);
    }
}
