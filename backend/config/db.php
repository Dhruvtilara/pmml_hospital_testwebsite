<?php

require_once __DIR__ . '/../vendor/autoload.php';

// Ensure consistent UTC date/time handling across PHP and MongoDB UTCDateTime
date_default_timezone_set('UTC');

// Load .env if it exists (skipped in Docker where env vars are injected directly)
if (file_exists(__DIR__ . '/../.env')) {
    $dotenv = Dotenv\Dotenv::createImmutable(__DIR__ . '/../');
    $dotenv->safeLoad();
}

// ── Helper: read env from $_ENV first, then getenv() (Render/Docker inject via system env) ──
function env(string $key, $default = null): ?string
{
    if (isset($_ENV[$key]) && $_ENV[$key] !== '') {
        return $_ENV[$key];
    }
    $val = getenv($key);
    return ($val !== false && $val !== '') ? $val : $default;
}

// Constants used across the app
$jwtSecret = env('JWT_SECRET');
if (!$jwtSecret) {
    $jwtSecret = 'fallback-dev-secret-change-me';
}
define('JWT_SECRET', $jwtSecret);
define('JWT_EXPIRY', (int) env('JWT_EXPIRY', '86400'));
define('UPLOAD_PATH', rtrim(__DIR__ . '/../' . ltrim(env('UPLOAD_PATH', './uploads/certs/'), './'), '/\\') . DIRECTORY_SEPARATOR);

if (!is_dir(UPLOAD_PATH)) {
    @mkdir(UPLOAD_PATH, 0755, true);
}

// MongoDB connection — lazy/shared helper so CORS headers can be sent before errors
$mongoUri = env('MONGO_URI');
$mongoDb  = env('MONGO_DB', 'pmml_hospital');

if (!$mongoUri) {
    if (php_sapi_name() !== 'cli' && !headers_sent()) {
        http_response_code(500);
        header('Content-Type: application/json');
    }
    echo json_encode(['error' => 'MONGO_URI not configured', 'code' => 'CONFIG_ERROR']);
    exit;
}

$mongoClient = new MongoDB\Client($mongoUri);
$db = $mongoClient->selectDatabase($mongoDb);
