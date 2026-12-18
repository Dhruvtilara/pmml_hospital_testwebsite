<?php

/**
 * API Response Handler
 * Standardizes all API responses (success & error)
 */

class ApiResponse
{
    /**
     * Send success response
     */
    public static function success($data = null, string $message = 'Success', int $code = 200): void
    {
        http_response_code($code);
        $payload = [
            'success'   => true,
            'message'   => $message,
            'timestamp' => date('c'),
        ];
        if (is_array($data)) {
            $payload = array_merge($data, $payload);
            $payload['data'] = $data;
        } else {
            $payload['data'] = $data;
        }
        echo json_encode($payload);
        exit;
    }

    /**
     * Send error response (includes both 'error' for frontend and 'message' for API consumers)
     */
    public static function error(string $message, int $code = 400, ?array $errors = null, string $errorCode = 'API_ERROR'): void
    {
        http_response_code($code);
        $payload = [
            'success'   => false,
            'error'     => $message,
            'message'   => $message,
            'code'      => $errorCode,
            'timestamp' => date('c'),
        ];
        if ($errors !== null) {
            $payload['errors'] = $errors;
        }
        echo json_encode($payload);
        exit;
    }

    public static function created($data, string $message = 'Resource created'): void
    {
        self::success($data, $message, 201);
    }

    public static function unauthorized(string $message = 'Unauthorized'): void
    {
        self::error($message, 401, null, 'AUTH_ERROR');
    }

    public static function forbidden(string $message = 'Forbidden'): void
    {
        self::error($message, 403, null, 'FORBIDDEN');
    }

    public static function notFound(string $message = 'Resource not found'): void
    {
        self::error($message, 404, null, 'NOT_FOUND');
    }

    public static function validationError(array $errors, string $message = 'Validation failed'): void
    {
        $firstError = reset($errors) ?: $message;
        self::error(is_string($firstError) ? $firstError : $message, 422, $errors, 'VALIDATION_ERROR');
    }

    public static function conflict(string $message = 'Resource already exists'): void
    {
        self::error($message, 409, null, 'CONFLICT');
    }

    public static function serverError(string $message = 'Internal server error'): void
    {
        self::error($message, 500, null, 'SERVER_ERROR');
    }
}
