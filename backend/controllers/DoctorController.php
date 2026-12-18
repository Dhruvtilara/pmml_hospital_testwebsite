<?php

class DoctorController
{
    private $doctors;
    private $users;
    private $db;

    public function __construct($db)
    {
        $this->db      = $db;
        $this->doctors = $db->doctors;
        $this->users   = $db->users;
    }

    // GET /api/doctors
    public function list(): void
    {
        $cursor = $this->doctors->find([], ['sort' => ['name' => 1]]);

        $list = [];
        foreach ($cursor as $doc) {
            $list[] = $this->formatDoctor($doc);
        }

        echo json_encode(['doctors' => $list]);
    }

    // GET /api/doctors/:id
    public function getById(string $id): void
    {
        if (!Validator::isValidObjectId($id)) {
            ApiResponse::error('Invalid doctor ID', 422);
        }
        $doc = $this->doctors->findOne(['_id' => new MongoDB\BSON\ObjectId($id)]);
        if (!$doc) {
            ApiResponse::notFound('Doctor not found');
        }
        echo json_encode(['doctor' => $this->formatDoctor($doc)]);
    }

    // POST /api/doctors — Admin only, creates user account + doctor profile.
    public function add(): void
    {
        Auth::require(['admin'], $this->db);

        $isMultipart = strpos($_SERVER['CONTENT_TYPE'] ?? '', 'multipart/form-data') !== false;

        if ($isMultipart) {
            $name           = Validator::sanitizeString((string) ($_POST['name'] ?? ''));
            $email          = Validator::sanitizeEmail((string) ($_POST['email'] ?? ''));
            $specialization = Validator::sanitizeString((string) ($_POST['specialization'] ?? ''));
            $department     = Validator::sanitizeString((string) ($_POST['department'] ?? ''));
            $slots          = !empty($_POST['available_slots'])
                ? json_decode((string) $_POST['available_slots'], true)
                : [['start' => '09:00', 'end' => '17:00']];
        } else {
            $body           = json_decode(file_get_contents('php://input'), true) ?? [];
            $name           = Validator::sanitizeString((string) ($body['name'] ?? ''));
            $email          = Validator::sanitizeEmail((string) ($body['email'] ?? ''));
            $specialization = Validator::sanitizeString((string) ($body['specialization'] ?? ($body['specialty'] ?? '')));
            $department     = Validator::sanitizeString((string) ($body['department'] ?? 'General'));
            $slots          = $body['available_slots'] ?? [['start' => '09:00', 'end' => '17:00']];
        }

        if (!$name || !$email || !$specialization || !$department) {
            ApiResponse::error('name, email, specialization, and department are required', 422);
        }
        if (!Validator::isValidEmail($email)) {
            ApiResponse::error('Invalid email format', 422);
        }
        if (!is_array($slots) || empty($slots)) {
            $slots = [['start' => '09:00', 'end' => '17:00']];
        } else {
            foreach ($slots as $slot) {
                if (!Validator::isValidTimeSlot($slot)) {
                    ApiResponse::error('Each available_slot must have valid start and end times (start < end)', 422);
                }
            }
        }

        if ($this->users->findOne(['email' => $email])) {
            ApiResponse::conflict('Email already registered');
        }

        // Validate & save Certificate Upload if provided
        $certificates = [];
        if (!empty($_FILES['certificate']) && $_FILES['certificate']['error'] !== UPLOAD_ERR_NO_FILE) {
            $file       = $_FILES['certificate'];
            $validation = Validator::validateUpload($file);
            if (!$validation['valid']) {
                ApiResponse::error($validation['error'], 422);
            }

            $filename = 'cert_' . bin2hex(random_bytes(8)) . '.' . $validation['ext'];
            $dest     = UPLOAD_PATH . $filename;

            if (!move_uploaded_file($file['tmp_name'], $dest)) {
                ApiResponse::serverError('Failed to save certificate file');
            }

            $certificates[] = [
                'filename'      => $filename,
                'original_name' => basename((string) $file['name']),
                'mime_type'     => $validation['mime'],
                'size'          => (int) $file['size'],
                'uploaded_at'   => new MongoDB\BSON\UTCDateTime(),
                'verified'      => false,
                'verified_by'   => null,
                'verified_at'   => null,
            ];
        }

        $defaultPassword = Validator::generateSecurePassword();
        $now             = new MongoDB\BSON\UTCDateTime();

        $userDoc = [
            'name'       => $name,
            'email'      => $email,
            'password'   => password_hash($defaultPassword, PASSWORD_BCRYPT),
            'role'       => 'doctor',
            'phone'      => '',
            'is_active'  => true,
            'documents'  => [],
            'created_at' => $now,
            'updated_at' => $now,
        ];
        $userResult = $this->users->insertOne($userDoc);
        $userId     = $userResult->getInsertedId();

        $doctorDoc = [
            'user_id'         => $userId,
            'name'            => $name,
            'specialization'  => $specialization,
            'department'      => $department,
            'certificates'    => $certificates,
            'available_slots' => $slots,
            'status'          => 'on_duty',
            'created_at'      => $now,
            'updated_at'      => $now,
        ];
        $doctorResult = $this->doctors->insertOne($doctorDoc);
        $doctorId     = $doctorResult->getInsertedId();
        $created      = $this->doctors->findOne(['_id' => $doctorId]);

        http_response_code(201);
        echo json_encode([
            'doctor'           => $this->formatDoctor($created),
            'user_id'          => (string) $userId,
            'default_password' => $defaultPassword,
        ]);
    }

    // PUT /api/doctors/:id — Profile edit, status update, cert upload, cert verify.
    public function update(string $id): void
    {
        $user = Auth::require(['admin', 'doctor'], $this->db);
        if (!Validator::isValidObjectId($id)) {
            ApiResponse::error('Invalid doctor ID', 422);
        }

        $doctorId = new MongoDB\BSON\ObjectId($id);
        $doctor   = $this->doctors->findOne(['_id' => $doctorId]);

        if (!$doctor) {
            ApiResponse::notFound('Doctor not found');
        }

        if ($user->role === 'doctor' && (empty($doctor['user_id']) || (string) $doctor['user_id'] !== $user->sub)) {
            ApiResponse::forbidden('Can only update your own profile');
        }

        // Certificate upload (multipart)
        if (!empty($_FILES['certificate']) && $_FILES['certificate']['error'] !== UPLOAD_ERR_NO_FILE) {
            $file       = $_FILES['certificate'];
            $validation = Validator::validateUpload($file);
            if (!$validation['valid']) {
                ApiResponse::error($validation['error'], 422);
            }

            $filename = 'cert_' . bin2hex(random_bytes(8)) . '.' . $validation['ext'];
            $dest     = UPLOAD_PATH . $filename;

            if (!move_uploaded_file($file['tmp_name'], $dest)) {
                ApiResponse::serverError('Failed to save certificate file');
            }

            $certEntry = [
                'filename'      => $filename,
                'original_name' => basename((string) $file['name']),
                'mime_type'     => $validation['mime'],
                'size'          => (int) $file['size'],
                'uploaded_at'   => new MongoDB\BSON\UTCDateTime(),
                'verified'      => false,
                'verified_by'   => null,
                'verified_at'   => null,
            ];

            $this->doctors->updateOne(
                ['_id' => $doctorId],
                [
                    '$push' => ['certificates' => $certEntry],
                    '$set'  => ['updated_at' => new MongoDB\BSON\UTCDateTime()],
                ]
            );

            $updated = $this->doctors->findOne(['_id' => $doctorId]);
            echo json_encode(['doctor' => $this->formatDoctor($updated)]);
            return;
        }

        $body   = json_decode(file_get_contents('php://input'), true) ?? [];
        $action = $body['action'] ?? null;

        // Certificate verification (admin only)
        if ($action === 'verify') {
            if ($user->role !== 'admin') {
                ApiResponse::forbidden('Only admin can verify certificates');
            }
            $certFilename = (string) ($body['certificate_filename'] ?? '');
            if (!$certFilename) {
                ApiResponse::error('certificate_filename is required', 422);
            }

            $result = $this->doctors->updateOne(
                ['_id' => $doctorId, 'certificates.filename' => $certFilename],
                [
                    '$set' => [
                        'certificates.$.verified'    => true,
                        'certificates.$.verified_by' => new MongoDB\BSON\ObjectId($user->sub),
                        'certificates.$.verified_at' => new MongoDB\BSON\UTCDateTime(),
                        'updated_at'                 => new MongoDB\BSON\UTCDateTime(),
                    ],
                ]
            );

            if ($result->getMatchedCount() === 0) {
                ApiResponse::notFound('Certificate not found');
            }

            $updated = $this->doctors->findOne(['_id' => $doctorId]);
            echo json_encode(['doctor' => $this->formatDoctor($updated)]);
            return;
        }

        $setFields = [];
        if (!empty($body['status'])) {
            $allowed = ['on_duty', 'off_duty', 'in_consultation'];
            if (!in_array($body['status'], $allowed, true)) {
                ApiResponse::error('Invalid status', 422);
            }
            $setFields['status'] = $body['status'];
        }
        if (!empty($body['name'])) {
            $setFields['name'] = Validator::sanitizeString((string) $body['name']);
        }
        if (!empty($body['specialization'])) {
            $setFields['specialization'] = Validator::sanitizeString((string) $body['specialization']);
        }
        if (!empty($body['department'])) {
            $setFields['department'] = Validator::sanitizeString((string) $body['department']);
        }
        if (!empty($body['available_slots']) && is_array($body['available_slots'])) {
            foreach ($body['available_slots'] as $slot) {
                if (!Validator::isValidTimeSlot($slot)) {
                    ApiResponse::error('Invalid time slot in available_slots', 422);
                }
            }
            $setFields['available_slots'] = $body['available_slots'];
        }

        if (empty($setFields)) {
            ApiResponse::error('No valid fields to update', 422);
        }

        $setFields['updated_at'] = new MongoDB\BSON\UTCDateTime();
        $this->doctors->updateOne(['_id' => $doctorId], ['$set' => $setFields]);

        if (isset($setFields['name']) && !empty($doctor['user_id'])) {
            $this->users->updateOne(['_id' => $doctor['user_id']], ['$set' => ['name' => $setFields['name']]]);
        }

        $updated = $this->doctors->findOne(['_id' => $doctorId]);
        echo json_encode(['doctor' => $this->formatDoctor($updated)]);
    }

    // GET /api/doctors/assign
    public function assign(): void
    {
        $problem = (string) ($_GET['problem'] ?? '');
        $date    = trim((string) ($_GET['date'] ?? date('Y-m-d')));

        if (!Validator::isValidDate($date)) {
            ApiResponse::error('Invalid date format', 422);
        }

        $timeSlot = null;
        if (!empty($_GET['start']) && !empty($_GET['end'])) {
            $candidate = ['start' => $_GET['start'], 'end' => $_GET['end']];
            if (Validator::isValidTimeSlot($candidate)) {
                $timeSlot = $candidate;
            }
        }

        $service  = new DoctorAssign($this->db);
        $assigned = $service->assign($problem, $date, $timeSlot);

        if (!$assigned) {
            ApiResponse::notFound('No available doctor found');
        }

        echo json_encode($assigned);
    }

    // GET /api/uploads/certs/:filename — Authenticated file retrieval
    public function serveUpload(string $filename): void
    {
        $user = Auth::require(['admin', 'doctor', 'front_desk', 'queue_manager'], $this->db);

        $safe = basename($filename);
        if ($safe !== $filename || !preg_match('/^[a-zA-Z0-9._\-]+$/', $safe)) {
            ApiResponse::error('Invalid filename', 422);
        }

        // Doctors may only view their own uploaded certificates
        if ($user->role === 'doctor') {
            $doc = $this->doctors->findOne([
                'user_id'               => new MongoDB\BSON\ObjectId($user->sub),
                'certificates.filename' => $safe,
            ]);
            if (!$doc) {
                ApiResponse::forbidden('You can only view your own certificates');
            }
        } elseif ($user->role !== 'admin') {
            ApiResponse::forbidden('Only admins and owning doctors can view uploaded files');
        }

        $path = UPLOAD_PATH . $safe;
        if (!is_file($path)) {
            ApiResponse::notFound('File not found');
        }

        $ext = strtolower(pathinfo($safe, PATHINFO_EXTENSION));
        $mimeMap = [
            'pdf'  => 'application/pdf',
            'jpg'  => 'image/jpeg',
            'jpeg' => 'image/jpeg',
            'png'  => 'image/png',
        ];
        $mime = $mimeMap[$ext] ?? 'application/octet-stream';

        header('Content-Type: ' . $mime);
        header('Content-Disposition: inline; filename="' . $safe . '"');
        header('Content-Length: ' . filesize($path));
        readfile($path);
        exit;
    }

    // DELETE /api/doctors/:id
    public function delete(string $id): void
    {
        Auth::require(['admin'], $this->db);
        if (!Validator::isValidObjectId($id)) {
            ApiResponse::error('Invalid doctor ID', 422);
        }

        $doctorId = new MongoDB\BSON\ObjectId($id);
        $doctor   = $this->doctors->findOne(['_id' => $doctorId]);

        if (!$doctor) {
            ApiResponse::notFound('Doctor not found');
        }

        foreach ($doctor['certificates'] ?? [] as $cert) {
            $file = UPLOAD_PATH . basename((string) ($cert['filename'] ?? ''));
            if (is_file($file)) {
                @unlink($file);
            }
        }

        $this->doctors->deleteOne(['_id' => $doctorId]);

        if (!empty($doctor['user_id'])) {
            $this->users->deleteOne(['_id' => $doctor['user_id']]);
        }

        echo json_encode(['message' => 'Doctor and user account removed successfully']);
    }

    private function formatDoctor($doc): array
    {
        $certs = [];
        foreach ($doc['certificates'] ?? [] as $c) {
            $certs[] = [
                'filename'      => $c['filename'] ?? '',
                'original_name' => $c['original_name'] ?? ($c['filename'] ?? ''),
                'verified'      => (bool) ($c['verified'] ?? false),
                'uploaded_at'   => isset($c['uploaded_at']) ? $c['uploaded_at']->toDateTime()->format('c') : null,
            ];
        }

        $slots = [];
        foreach ($doc['available_slots'] ?? [] as $s) {
            $slots[] = ['start' => $s['start'], 'end' => $s['end']];
        }

        return [
            '_id'             => (string) $doc['_id'],
            'user_id'         => !empty($doc['user_id']) ? (string) $doc['user_id'] : null,
            'name'            => $doc['name'] ?? '',
            'specialization'  => $doc['specialization'] ?? ($doc['specialty'] ?? 'General Medicine'),
            'department'      => $doc['department'] ?? 'General',
            'status'          => $doc['status'] ?? 'off_duty',
            'certificates'    => $certs,
            'available_slots' => $slots,
        ];
    }
}
