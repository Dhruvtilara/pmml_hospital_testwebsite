<?php

class QueueService
{
    /**
     * Save a persistent notification document for a patient/user when user_id is present.
     */
    public static function saveNotification($db, ?string $userId, ?string $appointmentId, string $event, string $message): void
    {
        if (!$db || !$userId || !Validator::isValidObjectId($userId)) {
            return;
        }
        try {
            $db->notifications->insertOne([
                'user_id'        => new MongoDB\BSON\ObjectId($userId),
                'appointment_id' => ($appointmentId && Validator::isValidObjectId($appointmentId))
                    ? new MongoDB\BSON\ObjectId($appointmentId)
                    : null,
                'event'          => $event,
                'message'        => $message,
                'read'           => false,
                'created_at'     => new MongoDB\BSON\UTCDateTime(),
            ]);
        } catch (Throwable $e) {
            // Do not break primary HTTP/WS flow if notification persistence fails
        }
    }

    /**
     * Recalculate queue_position for all waiting patients (pending/confirmed/in_queue)
     * while preserving any active in_consultation appointment as current_position.
     */
    public static function reorderQueue($db, string $doctorId, string $date): void
    {
        $dateObj     = Validator::dateToUtc($date);
        $doctorObjId = new MongoDB\BSON\ObjectId($doctorId);

        // Find active in-consultation appointment (if any)
        $activeAppt = $db->appointments->findOne([
            'doctor_id'        => $doctorObjId,
            'appointment_date' => $dateObj,
            'status'           => 'in_consultation',
        ]);

        // Get all waiting appointments ordered by queue_position then appointment_number
        $cursor = $db->appointments->find(
            [
                'doctor_id'        => $doctorObjId,
                'appointment_date' => $dateObj,
                'status'           => ['$in' => ['pending', 'confirmed', 'in_queue']],
            ],
            ['sort' => ['queue_position' => 1, 'appointment_number' => 1]]
        );

        $newPosition  = 1;
        $newQueueList = [];

        if ($activeAppt) {
            $newQueueList[] = self::buildQueueItem($db, $activeAppt, (int) ($activeAppt['appointment_number'] ?? 1), 'in_consultation');
        }

        foreach ($cursor as $appt) {
            $db->appointments->updateOne(
                ['_id' => $appt['_id']],
                ['$set' => [
                    'queue_position' => $newPosition,
                    'updated_at'     => new MongoDB\BSON\UTCDateTime(),
                ]]
            );

            $newQueueList[] = self::buildQueueItem($db, $appt, $newPosition, 'waiting');
            $newPosition++;
        }

        $waitingCount    = $newPosition - 1;
        $currentPosition = $activeAppt ? (int) ($activeAppt['appointment_number'] ?? 1) : 0;

        $db->queues->updateOne(
            ['doctor_id' => $doctorObjId, 'date' => $dateObj],
            [
                '$set' => [
                    'current_position' => $currentPosition,
                    'queue_list'       => $newQueueList,
                    'total_active'     => $waitingCount,
                    'last_updated'     => new MongoDB\BSON\UTCDateTime(),
                ],
            ],
            ['upsert' => true]
        );
    }

    private static function buildQueueItem($db, $appt, int $position, string $queueStatus): array
    {
        $patientName  = $appt['patient_name'] ?? '';
        $patientPhone = $appt['patient_phone'] ?? '';

        if (!$patientName && !empty($appt['patient_id'])) {
            $patient = $db->users->findOne(['_id' => $appt['patient_id']]);
            if ($patient) {
                $patientName  = $patient['name'] ?? 'Patient';
                $patientPhone = $patient['phone'] ?? '';
            }
        }

        return [
            'position'            => $position,
            'appointment_number'  => (int) ($appt['appointment_number'] ?? $position),
            'appointment_id'      => $appt['_id'],
            'patient_id'          => $appt['patient_id'] ?? null,
            'patient_name'        => $patientName ?: 'Patient',
            'patient_phone'       => $patientPhone,
            'problem_description' => (string) ($appt['problem_description'] ?? ''),
            'time_slot'           => isset($appt['time_slot']) ? (array) $appt['time_slot'] : ['start' => '', 'end' => ''],
            'booking_type'        => (string) ($appt['booking_type'] ?? 'online'),
            'status'              => $queueStatus,
        ];
    }

    /**
     * Check waiting patients' positions and send WS + persistent notifications for positions 5, 3, 2, 1.
     */
    public static function triggerNotifications($db, string $doctorId, string $date): void
    {
        $dateObj     = Validator::dateToUtc($date);
        $doctorObjId = new MongoDB\BSON\ObjectId($doctorId);

        $notifyPositions = [5 => 'pos_5', 3 => 'pos_3', 2 => 'pos_2', 1 => 'pos_1'];

        $cursor = $db->appointments->find([
            'doctor_id'        => $doctorObjId,
            'appointment_date' => $dateObj,
            'status'           => ['$in' => ['pending', 'confirmed', 'in_queue']],
        ]);

        foreach ($cursor as $appt) {
            $pos  = (int) ($appt['queue_position'] ?? 0);
            $sent = isset($appt['notifications_sent']) ? (array) $appt['notifications_sent'] : [];

            if (!isset($notifyPositions[$pos])) {
                continue;
            }

            $key = $notifyPositions[$pos];
            if (in_array($key, $sent, true)) {
                continue;
            }

            $message = self::positionMessage($pos);
            self::broadcastToPatient(
                (string) $appt['_id'],
                'queue.position',
                [
                    'appointment_id' => (string) $appt['_id'],
                    'position'       => $pos,
                    'message'        => $message,
                ]
            );

            self::saveNotification(
                $db,
                !empty($appt['patient_id']) ? (string) $appt['patient_id'] : null,
                (string) $appt['_id'],
                'queue.position',
                $message
            );

            $db->appointments->updateOne(
                ['_id' => $appt['_id']],
                ['$push' => ['notifications_sent' => $key]]
            );
        }
    }

    public static function broadcastToPatient(string $appointmentId, string $event, array $payload): void
    {
        $payload['event'] = $event;
        self::sendToWsServer(['type' => 'patient', 'appointment_id' => $appointmentId, 'data' => $payload]);
    }

    public static function broadcastQueueUpdated($db, string $doctorId, string $date): void
    {
        $dateObj = Validator::dateToUtc($date);

        $queue = $db->queues->findOne([
            'doctor_id' => new MongoDB\BSON\ObjectId($doctorId),
            'date'      => $dateObj,
        ]);

        $queueList = [];
        if ($queue && !empty($queue['queue_list'])) {
            foreach ($queue['queue_list'] as $item) {
                $queueList[] = [
                    'position'            => $item['position'],
                    'appointment_number'  => $item['appointment_number'] ?? $item['position'],
                    'appointment_id'      => (string) $item['appointment_id'],
                    'patient_id'          => !empty($item['patient_id']) ? (string) $item['patient_id'] : null,
                    'patient_name'        => $item['patient_name'] ?? 'Patient',
                    'problem_description' => $item['problem_description'] ?? '',
                    'time_slot'           => isset($item['time_slot']) ? (array) $item['time_slot'] : null,
                    'status'              => $item['status'],
                ];
            }
        }

        self::sendToWsServer([
            'type' => 'staff',
            'data' => [
                'event'            => 'queue.updated',
                'doctor_id'        => $doctorId,
                'date'             => $date,
                'queue_list'       => $queueList,
                'current_position' => $queue ? (int) ($queue['current_position'] ?? 0) : 0,
                'total_active'     => $queue ? (int) ($queue['total_active'] ?? 0) : 0,
            ],
        ]);
    }

    private static function sendToWsServer(array $payload): void
    {
        $tcpHost = env('WS_INTERNAL_HOST', '127.0.0.1');
        $tcpPort = (int) env('WS_TCP_PORT', '8002');
        $socket  = @fsockopen($tcpHost, $tcpPort, $errno, $errstr, 1);

        if ($socket) {
            fwrite($socket, json_encode($payload) . "\n");
            fclose($socket);
        }
    }

    private static function positionMessage(int $pos): string
    {
        return match ($pos) {
            5 => '5 patients ahead — start heading over',
            3 => '3 patients ahead — please be ready',
            2 => '2 patients ahead — proceed to waiting area',
            1 => 'You are next!',
            default => "You are at position {$pos}",
        };
    }
}
