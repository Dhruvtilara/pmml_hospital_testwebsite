import express from 'express';
import { serveUpload } from '../controllers/doctorController.js';
import { authMiddleware, roleMiddleware } from '../middleware/auth.js';

const router = express.Router();

router.get(
  '/certs/:filename',
  authMiddleware,
  roleMiddleware('admin', 'doctor', 'front_desk', 'queue_manager'),
  serveUpload
);

export default router;
