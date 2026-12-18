<?php

// ── 1. Bootstrap (load autoload, helpers, and DB) ─────────────────────
require_once __DIR__ . '/vendor/autoload.php';
require_once __DIR__ . '/helpers/Validator.php';
require_once __DIR__ . '/helpers/ApiResponse.php';
require_once __DIR__ . '/helpers/ErrorHandler.php';
require_once __DIR__ . '/config/db.php';  // loads .env, $db, constants, env() helper

// ── 2. CORS Headers — Dynamic origin from ALLOWED_ORIGINS env var ─────
$allowedOriginsRaw = env('ALLOWED_ORIGINS', '*');
$allowedOrigins    = array_values(array_filter(array_map('trim', explode(',', (string) $allowedOriginsRaw))));
$requestOrigin     = $_SERVER['HTTP_ORIGIN'] ?? '';

if (empty($allowedOrigins) || in_array('*', $allowedOrigins, true)) {
    header('Access-Control-Allow-Origin: *');
} elseif ($requestOrigin && in_array($requestOrigin, $allowedOrigins, true)) {
    header("Access-Control-Allow-Origin: {$requestOrigin}");
    header('Access-Control-Allow-Credentials: true');
    header('Vary: Origin');
} else {
    header("Access-Control-Allow-Origin: {$allowedOrigins[0]}");
    header('Vary: Origin');
}

header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, PATCH, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With');
header('Access-Control-Max-Age: 86400');
header('Content-Type: application/json');
ini_set('display_errors', '0');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

// ── 3. Autoload middleware, controllers, services ─────────────────────
require_once __DIR__ . '/middleware/Auth.php';

require_once __DIR__ . '/controllers/AuthController.php';
require_once __DIR__ . '/controllers/AppointmentController.php';
require_once __DIR__ . '/controllers/QueueController.php';
require_once __DIR__ . '/controllers/DoctorController.php';
require_once __DIR__ . '/controllers/DashboardController.php';
require_once __DIR__ . '/controllers/AdminController.php';
require_once __DIR__ . '/controllers/NotificationController.php';

require_once __DIR__ . '/services/QueueService.php';
require_once __DIR__ . '/services/DoctorAssign.php';

// ── Router setup ──────────────────────────────────────────────────────
$router = new Bramus\Router\Router();

$router->set404(function () {
    ApiResponse::notFound('Route not found');
});

// ── Register all routes ───────────────────────────────────────────────
require_once __DIR__ . '/routes.php';

// ── Global error wrapper ──────────────────────────────────────────────
try {
    $router->run();
} catch (Throwable $e) {
    ErrorHandler::handle($e);
}
