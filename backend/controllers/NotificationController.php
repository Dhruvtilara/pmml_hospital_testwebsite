<?php

class NotificationController
{
    private $notifications;
    private $db;

    public function __construct($db)
    {
        $this->db            = $db;
        $this->notifications = $db->notifications;
    }

    // GET /api/notifications
    public function list(): void
    {
        $user = Auth::verify($this->db);

        $cursor = $this->notifications->find(
            ['user_id' => new MongoDB\BSON\ObjectId($user->sub)],
            ['sort' => ['created_at' => -1], 'limit' => 50]
        );

        $list = [];
        foreach ($cursor as $n) {
            $list[] = [
                '_id'            => (string) $n['_id'],
                'appointment_id' => !empty($n['appointment_id']) ? (string) $n['appointment_id'] : null,
                'event'          => $n['event'] ?? 'info',
                'message'        => $n['message'] ?? '',
                'read'           => (bool) ($n['read'] ?? false),
                'created_at'     => isset($n['created_at']) ? $n['created_at']->toDateTime()->format('c') : date('c'),
            ];
        }

        echo json_encode(['notifications' => $list]);
    }

    // PUT /api/notifications/read
    public function markRead(): void
    {
        $user = Auth::verify($this->db);

        $result = $this->notifications->updateMany(
            ['user_id' => new MongoDB\BSON\ObjectId($user->sub), 'read' => false],
            ['$set' => ['read' => true]]
        );

        echo json_encode(['updated' => $result->getModifiedCount()]);
    }
}
