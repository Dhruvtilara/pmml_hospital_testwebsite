import express from 'express';
import { getDashboard } from '../controllers/dashboardController.js';
import { authMiddleware, roleMiddleware } from '../middleware/auth.js';

const router = express.Router();

router.get('/', authMiddleware, roleMiddleware('admin', 'queue_manager'), getDashboard);

export default router;
