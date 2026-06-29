/**
 * middleware/rbac.js
 * Role-based access control. Use after protect().
 * Usage: router.post('/ad', protect, allowRoles('verified', 'business', 'ambassador'), ctrl.create)
 */

import { ApiError } from '../utils/apiError.js';

export function allowRoles(...roles) {
  return (req, _res, next) => {
    if (!req.user) return next(ApiError.unauthorized());
    if (!roles.includes(req.user.accountType)) {
      return next(ApiError.forbidden(`Requires role: ${roles.join(' or ')}`));
    }
    next();
  };
}
