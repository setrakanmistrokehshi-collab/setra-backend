import { Router } from 'express';
import { protect } from '../middleware/auth.js';
import { messageLimiter } from '../middleware/rateLimiter.js';
import { validate, schemas } from '../middleware/validate.js';
import * as ctrl from '../controllers/messageController.js';

const router = Router();
router.use(protect);

router.post('/send',              messageLimiter, validate(schemas.sendMessage), ctrl.send);
router.post('/decrypt',                           ctrl.decrypt);
router.get('/conversations',                      ctrl.conversations);
router.get('/unread-count',                       ctrl.unreadCount);
router.get('/history/:recipientId',               ctrl.history);
router.put('/status/:messageId',                  ctrl.updateStatus);
router.delete('/:messageId',                      ctrl.remove);

export default router;
