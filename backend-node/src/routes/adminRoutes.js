import express from 'express';
import { addUser, deleteUser, listUsers, updateUser } from '../controllers/adminController.js';
import { authMiddleware, roleMiddleware } from '../middleware/auth.js';
import { docUpload } from '../middleware/upload.js';

const router = express.Router();

router.use(authMiddleware, roleMiddleware('admin'));

router.get('/users', listUsers);
router.post('/users', docUpload.single('document'), addUser);
router.put('/users/:id', updateUser);
router.delete('/users/:id', deleteUser);

export default router;
