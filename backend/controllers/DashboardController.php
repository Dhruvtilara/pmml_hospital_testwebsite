<?php

class DashboardController
{
    private $appointments;
    private $doctors;
    private $queues;
    private $db;

    public function __construct($db)
    {
        $this->db           = $db;
        $this->appointments = $db->appointments;
        $this->doctors      = $db->doctors;
        $this->queues       = $db->queues;
    }

    // GET /api/dashboard?date=YYYY-MM-DD
    public function index(): void
    {
        Auth::require(['admin', 'queue_manager'], $this->db);

        $today = trim((string) ($_GET['date'] ?? date('Y-m-d')));
        if (!Validator::isValidDate($today)) {
            ApiResponse::error('Invalid date format', 422);
        }
        $dateObj = Validator::dateToUtc($today);

        $totalToday = $this->appointments->countDocuments(['appointment_date' => $dateObj]);

        $onlineCount = $this->appointments->countDocuments([
            'appointment_date' => $dateObj,
            'booking_type'     => 'online',
        ]);
        $walkinCount = $this->appointments->countDocuments([
            'appointment_date' => $dateObj,
            'booking_type'     => 'walk_in',
        ]);
        $completedToday = $this->appointments->countDocuments([
            'appointment_date' => $dateObj,
            'status'           => 'completed',
        ]);
        $waitingToday = $this->appointments->countDocuments([
            'appointment_date' => $dateObj,
            'status'           => ['$in' => ['pending', 'confirmed', 'in_queue']],
        ]);

        $totalDoctors        = $this->doctors->countDocuments([]);
        $onDutyDoctors       = $this->doctors->countDocuments(['status' => 'on_duty']);
        $inConsultDoctors    = $this->doctors->countDocuments(['status' => 'in_consultation']);
        $offDutyDoctors      = $this->doctors->countDocuments(['status' => 'off_duty']);

        $doctorsCursor = $this->doctors->find([]);
        $departments   = [];
        $alerts        = [];

        foreach ($doctorsCursor as $doc) {
            $dept = (string) ($doc['department'] ?? 'General');
            $dId  = $doc['_id'];

            $queue = $this->queues->findOne([
                'doctor_id' => $dId,
                'date'      => $dateObj,
            ]);
            $load = $queue ? (int) ($queue['total_active'] ?? 0) : 0;

            if (!isset($departments[$dept])) {
                $departments[$dept] = 0;
            }
            $departments[$dept] += $load;

            if ($load > 15) {
                $alerts[] = [
                    'type'      => 'long_queue',
                    'doctor_id' => (string) $dId,
                    'message'   => ($doc['name'] ?? 'Doctor') . ' queue > 15 patients',
                ];
            }
        }

        $deptList = [];
        foreach ($departments as $name => $load) {
            $deptList[] = ['name' => $name, 'queue_load' => $load];
        }

        echo json_encode([
            'date'                 => $today,
            'total_patients_today' => $totalToday,
            'online_bookings'      => $onlineCount,
            'walkin_bookings'      => $walkinCount,
            'completed_today'      => $completedToday,
            'waiting_today'        => $waitingToday,
            'doctors'              => [
                'total'           => $totalDoctors,
                'on_duty'         => $onDutyDoctors,
                'in_consultation' => $inConsultDoctors,
                'off_duty'        => $offDutyDoctors,
            ],
            'departments'          => $deptList,
            'alerts'               => $alerts,
        ]);
    }
}
