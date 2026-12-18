<?php

class DoctorAssign
{
    private $doctors;
    private $queues;

    // Keyword map: problem words/stems → specialization
    private array $keywordMap = [
        'heart'      => 'Cardiology',
        'chest'      => 'Cardiology',
        'cardiac'    => 'Cardiology',
        'bp'         => 'Cardiology',
        'pressure'   => 'Cardiology',
        'skin'       => 'Dermatology',
        'rash'       => 'Dermatology',
        'acne'       => 'Dermatology',
        'itch'       => 'Dermatology',
        'bone'       => 'Orthopedics',
        'joint'      => 'Orthopedics',
        'fracture'   => 'Orthopedics',
        'knee'       => 'Orthopedics',
        'back'       => 'Orthopedics',
        'brain'      => 'Neurology',
        'headache'   => 'Neurology',
        'migraine'   => 'Neurology',
        'seizure'    => 'Neurology',
        'nerve'      => 'Neurology',
        'child'      => 'Pediatrics',
        'baby'       => 'Pediatrics',
        'infant'     => 'Pediatrics',
        'pediatric'  => 'Pediatrics',
        'eye'        => 'Ophthalmology',
        'vision'     => 'Ophthalmology',
        'teeth'      => 'Dentistry',
        'tooth'      => 'Dentistry',
        'dental'     => 'Dentistry',
        'mental'     => 'Psychiatry',
        'anxiety'    => 'Psychiatry',
        'depress'    => 'Psychiatry',
        'pregnancy'  => 'Gynecology',
        'gynec'      => 'Gynecology',
        'kidney'     => 'Nephrology',
        'urine'      => 'Nephrology',
        'sugar'      => 'Endocrinology',
        'diabet'     => 'Endocrinology',
        'thyroid'    => 'Endocrinology',
        'ear'        => 'ENT',
        'nose'       => 'ENT',
        'throat'     => 'ENT',
    ];

    public function __construct($db)
    {
        $this->doctors = $db->doctors;
        $this->queues  = $db->queues;
    }

    /**
     * Find the best available on-duty doctor for a given problem, date, and optional time slot.
     */
    public function assign(string $problemDescription, string $date, ?array $timeSlot = null): ?array
    {
        $specialization = $this->detectSpecialization($problemDescription);

        // Try matched specialization first, fall back to General Medicine, then any on-duty doctor
        $result = $this->findBestDoctor($specialization, $date, $timeSlot);

        if (!$result && $specialization !== 'General Medicine') {
            $result = $this->findBestDoctor('General Medicine', $date, $timeSlot);
        }

        if (!$result) {
            $result = $this->findBestDoctor(null, $date, $timeSlot);
        }

        return $result;
    }

    private function detectSpecialization(string $problem): string
    {
        $clean = strtolower(trim($problem));
        $words = preg_split('/\s+/', $clean) ?: [];

        foreach ($words as $word) {
            $word = preg_replace('/[^a-z]/', '', $word);
            if (!$word) {
                continue;
            }
            if (isset($this->keywordMap[$word])) {
                return $this->keywordMap[$word];
            }
            // Prefix / plural matching (e.g. "headaches", "fractures", "diabetic")
            foreach ($this->keywordMap as $keyword => $spec) {
                if (strlen($keyword) >= 4 && str_starts_with($word, $keyword)) {
                    return $spec;
                }
            }
        }

        return 'General Medicine';
    }

    private function slotMatchesDoctor(array $availableSlots, ?array $requestedSlot): bool
    {
        if (!$requestedSlot || empty($availableSlots)) {
            return true;
        }
        $reqStart = $requestedSlot['start'] ?? '';
        $reqEnd   = $requestedSlot['end'] ?? '';
        if (!$reqStart || !$reqEnd) {
            return true;
        }
        foreach ($availableSlots as $slot) {
            $sStart = $slot['start'] ?? '';
            $sEnd   = $slot['end'] ?? '';
            if ($sStart <= $reqStart && $sEnd >= $reqEnd) {
                return true;
            }
        }
        return false;
    }

    private function findBestDoctor(?string $specialization, string $date, ?array $timeSlot = null): ?array
    {
        $dateObj = Validator::dateToUtc($date);
        $query   = ['status' => 'on_duty'];
        if ($specialization !== null) {
            $query['specialization'] = $specialization;
        }

        $cursor   = $this->doctors->find($query);
        $best     = null;
        $bestLoad = PHP_INT_MAX;

        $fallback     = null;
        $fallbackLoad = PHP_INT_MAX;

        foreach ($cursor as $doc) {
            $queue = $this->queues->findOne([
                'doctor_id' => $doc['_id'],
                'date'      => $dateObj,
            ]);

            $load = $queue ? (int) ($queue['total_active'] ?? 0) : 0;
            $slots = [];
            foreach ($doc['available_slots'] ?? [] as $s) {
                $slots[] = ['start' => $s['start'], 'end' => $s['end']];
            }

            $candidate = [
                'doctor_id'            => (string) $doc['_id'],
                'name'                 => $doc['name'],
                'specialization'       => $doc['specialization'],
                'department'           => $doc['department'] ?? '',
                'current_queue_length' => $load,
            ];

            if ($this->slotMatchesDoctor($slots, $timeSlot)) {
                if ($load < $bestLoad) {
                    $bestLoad = $load;
                    $best     = $candidate;
                }
            } elseif ($load < $fallbackLoad) {
                $fallbackLoad = $load;
                $fallback     = $candidate;
            }
        }

        return $best ?? $fallback;
    }
}
