<?php

class AdminController
{
    private $users;
    private $doctors;
    private $db;

    public function __construct($db)
    {
        $this->db      = $db;
        $this->users   = $db->users;
        $this->doctors = $db->doctors;
    }

    // GET /api/admin/users
    public function listUsers(): void
    {
        Auth::require(['admin'], $this->db);

        $cursor = $this->users->find([], ['sort' => ['created_at' => -1]]);

        $list = [];
        foreach ($cursor as $u) {
            $docs = [];
            foreach ($u['documents'] ?? [] as $d) {
                $docs[] = [
                    'filename'      => $d['filename'] ?? '',
                    'original_name' => $d['original_name'] ?? '',
                    'uploaded_at'   => isset($d['uploaded_at']) ? $d['uploaded_at']->toDateTime()->format('c') : null,
                ];
            }
            $list[] = [
                '_id'       => (string) $u['_id'],
                'name'      => $u['name'] ?? '',
                'email'     => $u['email'] ?? '',
                'phone'     => $u['phone'] ?? '',
                'role'      => $u['role'] ?? 'patient',
                'is_active' => (bool) ($u['is_active'] ?? true),
                'documents' => $docs,
            ];
        }

        echo json_encode(['users' => $list]);
    }

    // POST /api/admin/users — Admin only, create staff user with optional document.
    public function addUser(): void
    {
        Auth::require(['admin'], $this->db);

        $isMultipart = strpos($_SERVER['CONTENT_TYPE'] ?? '', 'multipart/form-data') !== false;

        if ($isMultipart) {
            $name  = Validator::sanitizeString((string) ($_POST['name'] ?? ''));
            $email = Validator::sanitizeEmail((string) ($_POST['email'] ?? ''));
            $role  = trim((string) ($_POST['role'] ?? ''));
            $phone = Validator::sanitizeString((string) ($_POST['phone'] ?? ''));
        } else {
            $body  = json_decode(file_get_contents('php://input'), true) ?? [];
            $name  = Validator::sanitizeString((string) ($body['name'] ?? ''));
            $email = Validator::sanitizeEmail((string) ($body['email'] ?? ''));
            $role  = trim((string) ($body['role'] ?? ''));
            $phone = Validator::sanitizeString((string) ($body['phone'] ?? ''));
        }

        $allowedRoles = ['front_desk', 'queue_manager', 'admin'];
        if (!$name || !$email || !$role || !in_array($role, $allowedRoles, true)) {
            ApiResponse::error('name, email, and valid staff role required', 422);
        }
        if (!Validator::isValidEmail($email)) {
            ApiResponse::error('Invalid email format', 422);
        }

        if ($this->users->findOne(['email' => $email])) {
            ApiResponse::conflict('Email already registered');
        }

        $documents = [];
        if (!empty($_FILES['document']) && $_FILES['document']['error'] !== UPLOAD_ERR_NO_FILE) {
            $file       = $_FILES['document'];
            $validation = Validator::validateUpload($file);
            if (!$validation['valid']) {
                ApiResponse::error($validation['error'], 422);
            }

            $filename = 'doc_' . bin2hex(random_bytes(8)) . '.' . $validation['ext'];
            $dest     = UPLOAD_PATH . $filename;

            if (!move_uploaded_file($file['tmp_name'], $dest)) {
                ApiResponse::serverError('Failed to save staff document');
            }

            $documents[] = [
                'filename'      => $filename,
                'original_name' => basename((string) $file['name']),
                'mime_type'     => $validation['mime'],
                'size'          => (int) $file['size'],
                'uploaded_at'   => new MongoDB\BSON\UTCDateTime(),
            ];
        }

        $defaultPassword = Validator::generateSecurePassword();
        $now             = new MongoDB\BSON\UTCDateTime();

        $userDoc = [
            'name'       => $name,
            'email'      => $email,
            'phone'      => $phone,
            'password'   => password_hash($defaultPassword, PASSWORD_BCRYPT),
            'role'       => $role,
            'is_active'  => true,
            'documents'  => $documents,
            'created_at' => $now,
            'updated_at' => $now,
        ];

        $result = $this->users->insertOne($userDoc);
        $userId = (string) $result->getInsertedId();

        http_response_code(201);
        echo json_encode([
            'user' => [
                '_id'       => $userId,
                'name'      => $name,
                'email'     => $email,
                'phone'     => $phone,
                'role'      => $role,
                'is_active' => true,
                'documents' => array_map(fn($d) => [
                    'filename'      => $d['filename'],
                    'original_name' => $d['original_name'],
                    'uploaded_at'   => $d['uploaded_at']->toDateTime()->format('c'),
                ], $documents),
            ],
            'default_password' => $defaultPassword,
        ]);
    }

    // PUT /api/admin/users/:id
    public function updateUser(string $id): void
    {
        Auth::require(['admin'], $this->db);
        if (!Validator::isValidObjectId($id)) {
            ApiResponse::error('Invalid user ID', 422);
        }

        $body      = json_decode(file_get_contents('php://input'), true) ?? [];
        $setFields = [];

        if (isset($body['role'])) {
            if (!Validator::isValidRole((string) $body['role'])) {
                ApiResponse::error('Invalid role', 422);
            }
            $setFields['role'] = $body['role'];
        }

        if (isset($body['is_active'])) {
            $setFields['is_active'] = (bool) $body['is_active'];
        }

        if (empty($setFields)) {
            ApiResponse::error('Provide role or is_active to update', 422);
        }

        $userId = new MongoDB\BSON\ObjectId($id);
        $user   = $this->users->findOne(['_id' => $userId]);

        if (!$user) {
            ApiResponse::notFound('User not found');
        }

        $setFields['updated_at'] = new MongoDB\BSON\UTCDateTime();
        $this->users->updateOne(['_id' => $userId], ['$set' => $setFields]);

        // Auto-create linked doctor profile if promoted to doctor without one
        if (($setFields['role'] ?? null) === 'doctor') {
            $existingDoc = $this->doctors->findOne(['user_id' => $userId]);
            if (!$existingDoc) {
                $now = new MongoDB\BSON\UTCDateTime();
                $this->doctors->insertOne([
                    'user_id'         => $userId,
                    'name'            => $user['name'],
                    'specialization'  => Validator::sanitizeString((string) ($body['specialization'] ?? 'General Medicine')),
                    'department'      => Validator::sanitizeString((string) ($body['department'] ?? 'General')),
                    'certificates'    => [],
                    'available_slots' => [['start' => '09:00', 'end' => '17:00']],
                    'status'          => 'on_duty',
                    'created_at'      => $now,
                    'updated_at'      => $now,
                ]);
            }
        }

        $updated = $this->users->findOne(['_id' => $userId]);

        echo json_encode([
            'user' => [
                '_id'       => (string) $updated['_id'],
                'name'      => $updated['name'],
                'email'     => $updated['email'],
                'phone'     => $updated['phone'] ?? '',
                'role'      => $updated['role'],
                'is_active' => (bool) ($updated['is_active'] ?? true),
            ],
        ]);
    }

    // DELETE /api/admin/users/:id
    public function deleteUser(string $id): void
    {
        $admin = Auth::require(['admin'], $this->db);
        if (!Validator::isValidObjectId($id)) {
            ApiResponse::error('Invalid user ID', 422);
        }
        if ($admin->sub === $id) {
            ApiResponse::error('Cannot delete your own admin account', 422);
        }

        $userId = new MongoDB\BSON\ObjectId($id);
        $user   = $this->users->findOne(['_id' => $userId]);
        if (!$user) {
            ApiResponse::notFound('User not found');
        }

        foreach ($user['documents'] ?? [] as $doc) {
            $file = UPLOAD_PATH . basename((string) ($doc['filename'] ?? ''));
            if (is_file($file)) {
                @unlink($file);
            }
        }

        $doctor = $this->doctors->findOne(['user_id' => $userId]);
        if ($doctor) {
            foreach ($doctor['certificates'] ?? [] as $cert) {
                $file = UPLOAD_PATH . basename((string) ($cert['filename'] ?? ''));
                if (is_file($file)) {
                    @unlink($file);
                }
            }
            $this->doctors->deleteOne(['_id' => $doctor['_id']]);
        }

        $this->users->deleteOne(['_id' => $userId]);

        echo json_encode(['message' => 'User removed successfully']);
    }
}
