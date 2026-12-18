import express from 'express';
import {
  bookAppointment,
  getAppointmentsByDate,
  getMyAppointments,
  rescheduleAppointment,
  updateAppointmentNotes,
  updateAppointmentStatus,
} from '../controllers/appointmentController.js';
import { authMiddleware, roleMiddleware } from '../middleware/auth.js';

const router = express.Router();

router.get('/my', authMiddleware, roleMiddleware('patient'), getMyAppointments);
router.post(
  '/reschedule',
  authMiddleware,
  roleMiddleware('patient', 'queue_manager', 'front_desk'),
  rescheduleAppointment
);
router.post(
  '/',
  authMiddleware,
  roleMiddleware('patient', 'front_desk', 'queue_manager'),
  bookAppointment
);
router.put('/:id/status', authMiddleware, updateAppointmentStatus);
router.put(
  '/:id/notes',
  authMiddleware,
  roleMiddleware('doctor', 'admin'),
  updateAppointmentNotes
);
router.get(
  '/date/:date',
  authMiddleware,
  roleMiddleware('front_desk', 'queue_manager', 'admin', 'doctor'),
  getAppointmentsByDate
);

export default router;
