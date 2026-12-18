<?php

use Ratchet\MessageComponentInterface;
use Ratchet\ConnectionInterface;
use Ratchet\Server\IoServer;
use Ratchet\Http\HttpServer;
use Ratchet\WebSocket\WsServer;

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../helpers/Validator.php';
require_once __DIR__ . '/../middleware/Auth.php';

class QueueWsServer implements MessageComponentInterface
{
    private array $patientSubs = [];
    private array $staffSubs = [];
    private $db;

    public function __construct($db)
    {
        $this->db = $db;
    }

    public function onOpen(ConnectionInterface $conn): void
    {
        echo "New connection #{$conn->resourceId}\n";
    }

    public function onMessage(ConnectionInterface $from, $msg): void
    {
        $data = json_decode($msg, true);
        if (!$data || !isset($data['event'])) {
            return;
        }

        switch ($data['event']) {
            // Patient subscribes to their own appointment updates (JWT verified)
            case 'subscribe':
                $apptId = $data['appointment_id'] ?? null;
                $token  = $data['token'] ?? '';
                if (!$apptId || !Validator::isValidObjectId((string) $apptId)) {
                    $from->send(json_encode(['event' => 'error', 'message' => 'Valid appointment_id required']));
                    return;
                }
                if (!$token) {
                    $from->send(json_encode(['event' => 'error', 'message' => 'Authentication token required']));
                    return;
                }
                try {
                    $decoded = \Firebase\JWT\JWT::decode($token, new \Firebase\JWT\Key(JWT_SECRET, 'HS256'));
                    $appt = $this->db->appointments->findOne(['_id' => new MongoDB\BSON\ObjectId($apptId)]);
                    if (!$appt) {
                        $from->send(json_encode(['event' => 'error', 'message' => 'Appointment not found']));
                        return;
                    }
                    $isStaff = in_array($decoded->role, ['admin', 'queue_manager', 'front_desk', 'doctor'], true);
                    $isOwner = !empty($appt['patient_id']) && (string) $appt['patient_id'] === (string) ($decoded->sub ?? '');
                    if (!$isStaff && !$isOwner) {
                        $from->send(json_encode(['event' => 'error', 'message' => 'Forbidden appointment subscription']));
                        return;
                    }
                    $this->patientSubs[$apptId][$from->resourceId] = $from;
                    $from->send(json_encode(['event' => 'subscribed', 'appointment_id' => $apptId]));
                    echo "Patient subscribed to appointment {$apptId}\n";
                } catch (Exception $e) {
                    $from->send(json_encode(['event' => 'error', 'message' => 'Invalid token']));
                }
                break;

            // Staff subscribes to all queue updates
            case 'subscribe.staff':
                $token = $data['token'] ?? '';
                try {
                    $decoded = \Firebase\JWT\JWT::decode($token, new \Firebase\JWT\Key(JWT_SECRET, 'HS256'));
                    $allowed = ['admin', 'queue_manager', 'front_desk', 'doctor'];
                    if (in_array($decoded->role, $allowed, true)) {
                        $this->staffSubs[$from->resourceId] = $from;
                        $from->send(json_encode(['event' => 'subscribed.staff']));
                        echo "Staff subscribed #{$from->resourceId}\n";
                    } else {
                        $from->send(json_encode(['event' => 'error', 'message' => 'Insufficient permissions']));
                    }
                } catch (Exception $e) {
                    $from->send(json_encode(['event' => 'error', 'message' => 'Invalid token']));
                }
                break;
        }
    }

    public function onClose(ConnectionInterface $conn): void
    {
        unset($this->staffSubs[$conn->resourceId]);

        foreach ($this->patientSubs as $apptId => $conns) {
            unset($this->patientSubs[$apptId][$conn->resourceId]);
        }

        echo "Connection #{$conn->resourceId} closed\n";
    }

    public function onError(ConnectionInterface $conn, \Exception $e): void
    {
        echo "WS error: {$e->getMessage()}\n";
        $conn->close();
    }

    public function sendToAppointment(string $appointmentId, array $payload): void
    {
        $conns = $this->patientSubs[$appointmentId] ?? [];
        $msg   = json_encode($payload);
        foreach ($conns as $conn) {
            $conn->send($msg);
        }
    }

    public function sendToStaff(array $payload): void
    {
        $msg = json_encode($payload);
        foreach ($this->staffSubs as $conn) {
            $conn->send($msg);
        }
    }
}

class TcpPushListener
{
    private QueueWsServer $wsApp;

    public function __construct(QueueWsServer $wsApp)
    {
        $this->wsApp = $wsApp;
    }

    public function start(int $port): void
    {
        $server = stream_socket_server("tcp://0.0.0.0:{$port}", $errno, $errstr);
        if (!$server) {
            echo "TCP listener failed: {$errstr}\n";
            return;
        }

        echo "TCP push listener on port {$port}\n";
        stream_set_blocking($server, false);

        \React\EventLoop\Loop::get()->addReadStream($server, function ($server) {
            $conn = @stream_socket_accept($server, 0);
            if (!$conn) {
                return;
            }

            $line = fgets($conn);
            fclose($conn);

            if (!$line) {
                return;
            }

            $data = json_decode(trim($line), true);
            if (!$data) {
                return;
            }

            if (($data['type'] ?? '') === 'patient') {
                $this->wsApp->sendToAppointment($data['appointment_id'], $data['data']);
            } elseif (($data['type'] ?? '') === 'staff') {
                $this->wsApp->sendToStaff($data['data']);
            }
        });
    }
}

$wsApp   = new QueueWsServer($db);
$wsPort  = (int) env('WS_PORT', '8001');
$tcpPort = (int) env('WS_TCP_PORT', '8002');

$loop = \React\EventLoop\Loop::get();

$tcpListener = new TcpPushListener($wsApp);
$tcpListener->start($tcpPort);

$server = IoServer::factory(
    new HttpServer(new WsServer($wsApp)),
    $wsPort,
    '0.0.0.0',
    $loop
);

echo "PMML WebSocket server running on ws://0.0.0.0:{$wsPort}\n";
$server->run();
