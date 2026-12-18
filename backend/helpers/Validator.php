<?php

/**
 * Input Validation Helper Functions
 * Used across all controllers to validate request data
 */

class Validator
{
    private static array $errors = [];

    public static function isValidEmail(string $email): bool
    {
        return filter_var($email, FILTER_VALIDATE_EMAIL) !== false;
    }

    public static function isValidPassword(string $password): bool
    {
        return strlen($password) >= 6;
    }

    public static function isValidPhone(string $phone): bool
    {
        return preg_match('/^[0-9\s\-\+\(\)]{7,20}$/', trim($phone)) === 1;
    }

    public static function isValidDate(string $date): bool
    {
        $d = \DateTime::createFromFormat('Y-m-d', $date);
        return $d && $d->format('Y-m-d') === $date;
    }

    public static function isValidTime(string $time): bool
    {
        return preg_match('/^([0-1][0-9]|2[0-3]):[0-5][0-9]$/', $time) === 1;
    }

    public static function isValidTimeSlot($slot): bool
    {
        if (!is_array($slot)) {
            return false;
        }
        $start = $slot['start'] ?? '';
        $end   = $slot['end'] ?? '';
        if (!self::isValidTime($start) || !self::isValidTime($end)) {
            return false;
        }
        return $start < $end;
    }

    public static function isValidObjectId(string $id): bool
    {
        return preg_match('/^[a-fA-F0-9]{24}$/', $id) === 1;
    }

    public static function sanitizeString(string $input): string
    {
        return trim(strip_tags($input));
    }

    public static function sanitizeEmail(string $email): string
    {
        return strtolower(trim($email));
    }

    public static function isValidRole(string $role): bool
    {
        $validRoles = ['patient', 'doctor', 'front_desk', 'queue_manager', 'admin'];
        return in_array($role, $validRoles, true);
    }

    public static function isValidAppointmentStatus(string $status): bool
    {
        $validStatuses = [
            'pending',
            'confirmed',
            'in_queue',
            'in_consultation',
            'completed',
            'cancelled',
            'skipped',
            'rescheduled',
        ];
        return in_array($status, $validStatuses, true);
    }

    /**
     * Validate an uploaded certificate / document file (JPG, PNG, PDF up to 5 MB).
     * Returns ['valid' => bool, 'error' => ?string, 'ext' => ?string, 'mime' => ?string].
     */
    public static function validateUpload(array $file, int $maxBytes = 5242880): array
    {
        if (($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
            return ['valid' => false, 'error' => 'File upload failed'];
        }
        if (($file['size'] ?? 0) <= 0 || $file['size'] > $maxBytes) {
            return ['valid' => false, 'error' => 'File size must be between 1 byte and 5 MB'];
        }

        $ext = strtolower(pathinfo($file['name'] ?? '', PATHINFO_EXTENSION));
        $allowedExts = ['jpg', 'jpeg', 'png', 'pdf'];
        if (!in_array($ext, $allowedExts, true)) {
            return ['valid' => false, 'error' => 'Only JPG, PNG, and PDF files are allowed'];
        }

        $allowedMimes = ['image/jpeg', 'image/png', 'application/pdf'];
        $finfo = class_exists('finfo') ? new \finfo(FILEINFO_MIME_TYPE) : null;
        $mime  = $finfo ? $finfo->file($file['tmp_name']) : ($file['type'] ?? '');
        if ($mime && !in_array($mime, $allowedMimes, true)) {
            return ['valid' => false, 'error' => 'Invalid file content type'];
        }

        return ['valid' => true, 'ext' => $ext, 'mime' => $mime ?: 'application/octet-stream'];
    }

    public static function dateToUtc(string $date): \MongoDB\BSON\UTCDateTime
    {
        $dt = new \DateTimeImmutable($date . ' 00:00:00', new \DateTimeZone('UTC'));
        return new \MongoDB\BSON\UTCDateTime($dt->getTimestamp() * 1000);
    }

    public static function generateSecurePassword(int $bytes = 6): string
    {
        return 'pmml@' . bin2hex(random_bytes($bytes));
    }

    public static function getErrors(): array
    {
        return self::$errors;
    }

    public static function clearErrors(): void
    {
        self::$errors = [];
    }

    public static function addError(string $field, string $message): void
    {
        self::$errors[$field] = $message;
    }
}
