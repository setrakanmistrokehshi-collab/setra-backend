import { Router } from 'express';
import { protect } from '../middleware/auth.js';
import { validate, schemas } from '../middleware/validate.js';
import * as ctrl from '../controllers/userController.js';

const router = Router();

router.get('/search',           protect, ctrl.search);
router.get('/me',               protect, ctrl.getMe);
router.put('/me',               protect, validate(schemas.updateProfile), ctrl.updateProfile);
router.post('/me/public-key',   protect, ctrl.uploadPublicKey);
router.get('/:userId',          protect, ctrl.getProfile);
router.get('/:userId/key',      protect, ctrl.getPublicKey);

export default router;
