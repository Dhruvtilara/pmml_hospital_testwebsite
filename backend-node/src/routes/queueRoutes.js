import express from 'express';
import {
  getDoctorQueue,
  moveToNextPatient,
  skipPatient,
} from '../controllers/queueController.js';
import { authMiddleware, roleMiddleware } from '../middleware/auth.js';

const router = express.Router();

router.get('/:doctorId', authMiddleware, getDoctorQueue);
router.post(
  '/next',
  authMiddleware,
  roleMiddleware('doctor', 'queue_manager', 'front_desk'),
  moveToNextPatient
);
router.post(
  '/skip/:appointmentId',
  authMiddleware,
  roleMiddleware('doctor', 'queue_manager', 'admin', 'front_desk'),
  skipPatient
);

export default router;
