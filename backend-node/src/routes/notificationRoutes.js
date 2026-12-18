import express from 'express';
import { listNotifications, markNotificationsRead } from '../controllers/notificationController.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();

router.get('/', authMiddleware, listNotifications);
router.put('/read', authMiddleware, markNotificationsRead);

export default router;
