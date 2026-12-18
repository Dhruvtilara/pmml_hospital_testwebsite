<?php

/**
 * PHP Backend Unit Verification Script
 * Run inside Docker or local PHP 8.2+: php backend/tests/run_tests.php
 */

require_once __DIR__ . '/../helpers/Validator.php';

$failures = 0;

function assertTrue(bool $cond, string $label): void
{
    global $failures;
    if ($cond) {
        echo "  ✓ {$label}\n";
    } else {
        echo "  ✗ FAIL: {$label}\n";
        $failures++;
    }
}

echo "Running PMML PHP Backend Verification...\n";

assertTrue(Validator::isValidEmail('doctor@pmml.local'), 'Valid email accepted');
assertTrue(!Validator::isValidEmail('invalid-email'), 'Invalid email rejected');
assertTrue(Validator::isValidPassword('secret123'), 'Valid password accepted');
assertTrue(!Validator::isValidPassword('123'), 'Short password rejected');
assertTrue(Validator::isValidDate('2026-12-20'), 'Valid date accepted');
assertTrue(!Validator::isValidDate('2026-02-31'), 'Invalid calendar date rejected');
assertTrue(Validator::isValidTimeSlot(['start' => '09:00', 'end' => '09:30']), 'Valid time slot accepted');
assertTrue(!Validator::isValidTimeSlot(['start' => '11:00', 'end' => '09:30']), 'Inverted time slot rejected');
assertTrue(Validator::isValidObjectId('507f1f77bcf86cd799439011'), 'Valid ObjectId accepted');
assertTrue(!Validator::isValidObjectId('bad-id'), 'Invalid ObjectId rejected');
assertTrue(Validator::isValidAppointmentStatus('in_consultation'), 'Unified in_consultation status accepted');
assertTrue(Validator::isValidRole('queue_manager'), 'Valid role accepted');
assertTrue(!Validator::isValidRole('root'), 'Invalid role rejected');

$pw1 = Validator::generateSecurePassword();
$pw2 = Validator::generateSecurePassword();
assertTrue(str_starts_with($pw1, 'pmml@') && $pw1 !== $pw2, 'CSPRNG passwords generated uniquely');

if ($failures > 0) {
    echo "\n{$failures} check(s) failed.\n";
    exit(1);
}

echo "\nAll PHP helper checks passed.\n";
