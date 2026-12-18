<?php

/** @var \Bramus\Router\Router $router */
/** @var \MongoDB\Database $db */

function authCtrl($db): AuthController                 { return new AuthController($db); }
function apptCtrl($db): AppointmentController          { return new AppointmentController($db); }
function queueCtrl($db): QueueController               { return new QueueController($db); }
function doctorCtrl($db): DoctorController             { return new DoctorController($db); }
function dashCtrl($db): DashboardController            { return new DashboardController($db); }
function adminCtrl($db): AdminController               { return new AdminController($db); }
function notifCtrl($db): NotificationController        { return new NotificationController($db); }

// ── HEALTH CHECK ──────────────────────────────────────────────────
$router->get('/api/health', function () use ($db) {
    $dbStatus = 'connected';
    try {
        $db->command(['ping' => 1]);
    } catch (Throwable $e) {
        $dbStatus = 'disconnected';
    }
    echo json_encode([
        'status'    => $dbStatus === 'connected' ? 'ok' : 'degraded',
        'db'        => $dbStatus,
        'timestamp' => date('c'),
        'service'   => 'pmml-hospital-backend',
    ]);
});

// ── AUTH ──────────────────────────────────────────────────────────
$router->post('/api/auth/register', function () use ($db) {
    authCtrl($db)->register();
});

$router->post('/api/auth/login', function () use ($db) {
    authCtrl($db)->login();
});

$router->get('/api/auth/me', function () use ($db) {
    authCtrl($db)->me();
});

$router->put('/api/auth/profile', function () use ($db) {
    authCtrl($db)->updateProfile();
});

// ── NOTIFICATIONS ─────────────────────────────────────────────────
$router->get('/api/notifications', function () use ($db) {
    notifCtrl($db)->list();
});

$router->put('/api/notifications/read', function () use ($db) {
    notifCtrl($db)->markRead();
});

// ── APPOINTMENTS ──────────────────────────────────────────────────
$router->get('/api/appointments/my', function () use ($db) {
    apptCtrl($db)->my();
});

$router->post('/api/appointments/reschedule', function () use ($db) {
    apptCtrl($db)->reschedule();
});

$router->post('/api/appointments', function () use ($db) {
    apptCtrl($db)->book();
});

$router->put('/api/appointments/(\w+)/status', function ($id) use ($db) {
    apptCtrl($db)->updateStatus($id);
});

$router->put('/api/appointments/(\w+)/notes', function ($id) use ($db) {
    apptCtrl($db)->updateNotes($id);
});

$router->get('/api/appointments/date/([0-9\-]+)', function ($date) use ($db) {
    apptCtrl($db)->byDate($date);
});

// ── QUEUE ─────────────────────────────────────────────────────────
$router->get('/api/queue/(\w+)', function ($doctorId) use ($db) {
    queueCtrl($db)->getQueue($doctorId);
});

$router->post('/api/queue/next', function () use ($db) {
    queueCtrl($db)->next();
});

$router->post('/api/queue/skip/(\w+)', function ($appointmentId) use ($db) {
    queueCtrl($db)->skip($appointmentId);
});

// ── DOCTORS ───────────────────────────────────────────────────────
$router->get('/api/doctors/assign', function () use ($db) {
    doctorCtrl($db)->assign();
});

$router->get('/api/doctors', function () use ($db) {
    doctorCtrl($db)->list();
});

$router->get('/api/doctors/(\w+)', function ($id) use ($db) {
    doctorCtrl($db)->getById($id);
});

$router->post('/api/doctors', function () use ($db) {
    doctorCtrl($db)->add();
});

$router->put('/api/doctors/(\w+)', function ($id) use ($db) {
    doctorCtrl($db)->update($id);
});

$router->delete('/api/doctors/(\w+)', function ($id) use ($db) {
    doctorCtrl($db)->delete($id);
});

// ── UPLOADED FILES (Authenticated download/preview) ───────────────
$router->get('/api/uploads/certs/([a-zA-Z0-9._\-]+)', function ($filename) use ($db) {
    doctorCtrl($db)->serveUpload($filename);
});

// ── DASHBOARD + ADMIN ─────────────────────────────────────────────
$router->get('/api/dashboard', function () use ($db) {
    dashCtrl($db)->index();
});

$router->get('/api/admin/users', function () use ($db) {
    adminCtrl($db)->listUsers();
});

$router->post('/api/admin/users', function () use ($db) {
    adminCtrl($db)->addUser();
});

$router->put('/api/admin/users/(\w+)', function ($id) use ($db) {
    adminCtrl($db)->updateUser($id);
});

$router->delete('/api/admin/users/(\w+)', function ($id) use ($db) {
    adminCtrl($db)->deleteUser($id);
});
