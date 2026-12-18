<?php

/**
 * Error Handler Middleware
 * Handles exceptions and converts them to proper API responses
 */

class ErrorHandler
{
    public static function handle(\Throwable $exception): void
    {
        $code = $exception->getCode() ?: 500;
        if (!is_int($code) || $code < 400 || $code > 599) {
            $code = 500;
        }

        self::log($exception);

        $isDebug = strtolower((string) env('LOG_LEVEL', 'info')) === 'debug';
        $message = ($code < 500 || $isDebug)
            ? ($exception->getMessage() ?: 'Internal Server Error')
            : 'Internal server error';

        if (!headers_sent()) {
            http_response_code($code);
            header('Content-Type: application/json');
        }

        echo json_encode([
            'success'   => false,
            'error'     => $message,
            'message'   => $message,
            'code'      => $code === 500 ? 'SERVER_ERROR' : 'API_ERROR',
            'timestamp' => date('c'),
        ]);
        exit;
    }

    public static function handleDatabaseError(\Exception $e): void
    {
        self::log($e, 'DATABASE_ERROR');

        if (str_contains($e->getMessage(), 'duplicate key')) {
            ApiResponse::conflict('This resource already exists');
        } elseif (str_contains($e->getMessage(), 'connection')) {
            ApiResponse::serverError('Database connection failed');
        } else {
            ApiResponse::serverError('Database operation failed');
        }
    }

    public static function handleValidationError(array $errors): void
    {
        ApiResponse::validationError($errors, 'Validation failed');
    }

    public static function handleAuthError(string $message = 'Authentication failed'): void
    {
        ApiResponse::unauthorized($message);
    }

    public static function handleAuthorizationError(string $message = 'You do not have permission'): void
    {
        ApiResponse::forbidden($message);
    }

    private static function log(\Throwable $exception, string $type = 'EXCEPTION'): void
    {
        $logDir = __DIR__ . '/../logs';
        if (!is_dir($logDir)) {
            @mkdir($logDir, 0755, true);
        }

        $logFile = $logDir . '/error-' . date('Y-m-d') . '.log';
        $logMessage = sprintf(
            "[%s] %s: %s | File: %s:%d | Stack: %s\n",
            date('Y-m-d H:i:s'),
            $type,
            $exception->getMessage(),
            $exception->getFile(),
            $exception->getLine(),
            $exception->getTraceAsString()
        );

        @file_put_contents($logFile, $logMessage, FILE_APPEND);
    }
}

set_exception_handler([ErrorHandler::class, 'handle']);
set_error_handler(function ($errno, $errstr, $errfile, $errline) {
    // Respect @ error-suppression operator in PHP 8
    if (!(error_reporting() & $errno)) {
        return false;
    }
    throw new \ErrorException($errstr, 0, $errno, $errfile, $errline);
});
