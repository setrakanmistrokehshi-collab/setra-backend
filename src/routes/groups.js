import { Router } from 'express';
import { protect } from '../middleware/auth.js';
import { validate, schemas } from '../middleware/validate.js';
import * as ctrl from '../controllers/groupController.js';

const router = Router();
router.use(protect);

router.post('/',                          validate(schemas.createGroup),  ctrl.create);
router.get('/my',                                                          ctrl.myGroups);
router.get('/:groupId',                                                    ctrl.getGroup);
router.patch('/:groupId',                 validate(schemas.renameGroup),  ctrl.rename);
router.delete('/:groupId',                                                 ctrl.deleteGroup);
router.post('/:groupId/members',          validate(schemas.addMember),   ctrl.addMember);
router.delete('/:groupId/members',        validate(schemas.kickMember),  ctrl.kickMember);
router.post('/:groupId/admins',           validate(schemas.manageAdmin), ctrl.manageAdmin);

export default router;
