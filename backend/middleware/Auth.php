<?php

use Firebase\JWT\JWT;
use Firebase\JWT\Key;

class Auth
{
    private static function extractToken(): string
    {
        $headers = function_exists('getallheaders') ? getallheaders() : [];
        $raw = $headers['Authorization']
            ?? $headers['authorization']
            ?? $_SERVER['HTTP_AUTHORIZATION']
            ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION']
            ?? '';

        if (stripos($raw, 'Bearer ') === 0) {
            return trim(substr($raw, 7));
        }
        return trim($raw);
    }

    /**
     * Verify token and return decoded payload. Exits with 401/403 on failure.
     * When $db is supplied, also verifies the user exists and is active, syncing latest role.
     */
    public static function verify($db = null): object
    {
        $token = self::extractToken();

        if (!$token) {
            self::deny(401, 'No token provided');
        }

        try {
            $decoded = JWT::decode($token, new Key(JWT_SECRET, 'HS256'));
        } catch (Exception $e) {
            self::deny(401, 'Invalid or expired token');
        }

        if (empty($decoded->sub) || !Validator::isValidObjectId((string) $decoded->sub)) {
            self::deny(401, 'Invalid token subject');
        }

        if ($db !== null) {
            $userDoc = $db->users->findOne(['_id' => new MongoDB\BSON\ObjectId($decoded->sub)]);
            if (!$userDoc) {
                self::deny(401, 'User account no longer exists');
            }
            if (isset($userDoc['is_active']) && !$userDoc['is_active']) {
                self::deny(403, 'Account is deactivated');
            }
            $decoded->role = $userDoc['role'];
            $decoded->name = $userDoc['name'];
            $decoded->email = $userDoc['email'] ?? ($decoded->email ?? '');
        }

        return $decoded;
    }

    /**
     * Verify token AND check that role is in the allowed list.
     */
    public static function require(array $roles, $db = null): object
    {
        $user = self::verify($db);
        if (!in_array($user->role, $roles, true)) {
            self::deny(403, 'Insufficient permissions');
        }
        return $user;
    }

    public static function user($db = null): object
    {
        return self::verify($db);
    }

    private static function deny(int $code, string $msg): never
    {
        http_response_code($code);
        echo json_encode([
            'success' => false,
            'error'   => $msg,
            'message' => $msg,
            'code'    => $code === 403 ? 'FORBIDDEN' : 'AUTH_ERROR',
        ]);
        exit;
    }
}
