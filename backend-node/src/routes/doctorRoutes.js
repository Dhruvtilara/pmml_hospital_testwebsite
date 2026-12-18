import express from 'express';
import {
  addDoctor,
  assignDoctor,
  deleteDoctor,
  getDoctorById,
  getDoctors,
  updateDoctorProfile,
} from '../controllers/doctorController.js';
import { authMiddleware, roleMiddleware } from '../middleware/auth.js';
import { certUpload } from '../middleware/upload.js';

const router = express.Router();

// /assign must be defined before /:id
router.get('/assign', assignDoctor);
router.get('/', getDoctors);
router.get('/:id', getDoctorById);
router.post('/', authMiddleware, roleMiddleware('admin'), certUpload.single('certificate'), addDoctor);
router.put(
  '/:id',
  authMiddleware,
  roleMiddleware('doctor', 'admin'),
  certUpload.single('certificate'),
  updateDoctorProfile
);
router.delete('/:id', authMiddleware, roleMiddleware('admin'), deleteDoctor);

export default router;
