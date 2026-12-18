<?php

use Firebase\JWT\JWT;

class AuthController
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

    // POST /api/auth/register — Public, creates a patient account and returns a JWT.
    public function register(): void
    {
        $body = json_decode(file_get_contents('php://input'), true) ?? [];

        $name     = Validator::sanitizeString((string) ($body['name'] ?? ''));
        $email    = Validator::sanitizeEmail((string) ($body['email'] ?? ''));
        $password = (string) ($body['password'] ?? '');
        $phone    = Validator::sanitizeString((string) ($body['phone'] ?? ''));

        if (!$name || !$email || !$password) {
            ApiResponse::error('name, email, and password are required', 422);
        }
        if (!Validator::isValidEmail($email)) {
            ApiResponse::error('Invalid email format', 422);
        }
        if (!Validator::isValidPassword($password)) {
            ApiResponse::error('Password must be at least 6 characters', 422);
        }
        if ($phone !== '' && !Validator::isValidPhone($phone)) {
            ApiResponse::error('Invalid phone number format', 422);
        }

        if ($this->users->findOne(['email' => $email])) {
            ApiResponse::conflict('Email already registered');
        }

        $now = new MongoDB\BSON\UTCDateTime();
        $doc = [
            'name'       => $name,
            'email'      => $email,
            'password'   => password_hash($password, PASSWORD_BCRYPT),
            'role'       => 'patient',
            'phone'      => $phone,
            'is_active'  => true,
            'documents'  => [],
            'created_at' => $now,
            'updated_at' => $now,
        ];

        $result = $this->users->insertOne($doc);
        $userId = (string) $result->getInsertedId();

        $token = $this->makeToken($userId, 'patient', $name);

        http_response_code(201);
        echo json_encode([
            'token' => $token,
            'user'  => [
                '_id'   => $userId,
                'name'  => $name,
                'email' => $email,
                'phone' => $phone,
                'role'  => 'patient',
            ],
        ]);
    }

    // POST /api/auth/login — Public, works for all roles.
    public function login(): void
    {
        $body = json_decode(file_get_contents('php://input'), true) ?? [];

        $email    = Validator::sanitizeEmail((string) ($body['email'] ?? ''));
        $password = (string) ($body['password'] ?? '');

        if (!$email || !$password) {
            ApiResponse::error('email and password are required', 422);
        }

        $user = $this->users->findOne(['email' => $email]);

        if (!$user || !password_verify($password, $user['password'])) {
            ApiResponse::unauthorized('Invalid credentials');
        }

        if (isset($user['is_active']) && !$user['is_active']) {
            ApiResponse::forbidden('Account is deactivated');
        }

        $userId = (string) $user['_id'];
        $token  = $this->makeToken($userId, $user['role'], $user['name']);

        echo json_encode([
            'token' => $token,
            'user'  => [
                '_id'   => $userId,
                'name'  => $user['name'],
                'email' => $user['email'],
                'phone' => $user['phone'] ?? '',
                'role'  => $user['role'],
            ],
        ]);
    }

    // GET /api/auth/me — Returns verified live user record from DB.
    public function me(): void
    {
        $auth = Auth::verify($this->db);
        $user = $this->users->findOne(['_id' => new MongoDB\BSON\ObjectId($auth->sub)]);

        if (!$user) {
            ApiResponse::notFound('User not found');
        }

        echo json_encode([
            '_id'       => (string) $user['_id'],
            'name'      => $user['name'],
            'email'     => $user['email'],
            'phone'     => $user['phone'] ?? '',
            'role'      => $user['role'],
            'is_active' => $user['is_active'] ?? true,
        ]);
    }

    // PUT /api/auth/profile — Update own name, phone, and/or password.
    public function updateProfile(): void
    {
        $auth   = Auth::verify($this->db);
        $body   = json_decode(file_get_contents('php://input'), true) ?? [];
        $userId = new MongoDB\BSON\ObjectId($auth->sub);

        $user = $this->users->findOne(['_id' => $userId]);
        if (!$user) {
            ApiResponse::notFound('User not found');
        }

        $setFields = [];
        if (isset($body['name'])) {
            $name = Validator::sanitizeString((string) $body['name']);
            if (!$name) {
                ApiResponse::error('Name cannot be empty', 422);
            }
            $setFields['name'] = $name;
        }

        if (isset($body['phone'])) {
            $phone = Validator::sanitizeString((string) $body['phone']);
            if ($phone !== '' && !Validator::isValidPhone($phone)) {
                ApiResponse::error('Invalid phone number format', 422);
            }
            $setFields['phone'] = $phone;
        }

        if (!empty($body['new_password'])) {
            $current = (string) ($body['current_password'] ?? '');
            $newPass = (string) $body['new_password'];

            if (!$current || !password_verify($current, $user['password'])) {
                ApiResponse::error('Current password is incorrect', 422);
            }
            if (!Validator::isValidPassword($newPass)) {
                ApiResponse::error('New password must be at least 6 characters', 422);
            }
            $setFields['password'] = password_hash($newPass, PASSWORD_BCRYPT);
        }

        if (empty($setFields)) {
            ApiResponse::error('No profile fields provided to update', 422);
        }

        $setFields['updated_at'] = new MongoDB\BSON\UTCDateTime();
        $this->users->updateOne(['_id' => $userId], ['$set' => $setFields]);

        if (isset($setFields['name']) && $user['role'] === 'doctor') {
            $this->doctors->updateOne(['user_id' => $userId], ['$set' => ['name' => $setFields['name']]]);
        }

        $updated = $this->users->findOne(['_id' => $userId]);
        echo json_encode([
            'user' => [
                '_id'   => (string) $updated['_id'],
                'name'  => $updated['name'],
                'email' => $updated['email'],
                'phone' => $updated['phone'] ?? '',
                'role'  => $updated['role'],
            ],
        ]);
    }

    private function makeToken(string $id, string $role, string $name): string
    {
        $payload = [
            'sub'  => $id,
            'role' => $role,
            'name' => $name,
            'iat'  => time(),
            'exp'  => time() + JWT_EXPIRY,
        ];
        return JWT::encode($payload, JWT_SECRET, 'HS256');
    }
}
