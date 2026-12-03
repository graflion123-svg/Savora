import type { NextFunction, Request, Response } from 'express';
import { hasPermission, hasRole, type Permission, type RoleName } from '@savat/shared';
import { AppError } from './errorHandler';

export function requireRoles(...roles: RoleName[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError(401, 'UNAUTHORIZED', 'Authentication required'));
      return;
    }
    if (!hasRole(req.user.roles, roles)) {
      next(
        new AppError(
          403,
          'FORBIDDEN_ROLE',
          `Requires one of roles: ${roles.join(', ')}`,
        ),
      );
      return;
    }
    next();
  };
}

export function requirePermissions(...permissions: Permission[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError(401, 'UNAUTHORIZED', 'Authentication required'));
      return;
    }
    if (!hasPermission(req.user.permissions, permissions)) {
      next(
        new AppError(
          403,
          'FORBIDDEN_PERMISSION',
          `Missing required permission(s): ${permissions.join(', ')}`,
        ),
      );
      return;
    }
    next();
  };
}

/**
 * Enforces Business Rule #2:
 * Seller accounts must be approved before accessing restricted selling features.
 */
export function requireApprovedSeller(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) {
    next(new AppError(401, 'UNAUTHORIZED', 'Authentication required'));
    return;
  }
  if (!req.user.roles.includes('SELLER')) {
    next(new AppError(403, 'SELLER_ROLE_REQUIRED', 'Seller account required'));
    return;
  }
  if (req.user.sellerApprovalStatus !== 'APPROVED') {
    next(
      new AppError(
        403,
        'SELLER_NOT_APPROVED',
        `Seller account status is ${req.user.sellerApprovalStatus ?? 'PENDING'}. Admin approval is required before using this feature.`,
      ),
    );
    return;
  }
  if (req.user.storeStatus === 'SUSPENDED' || req.user.storeStatus === 'BANNED') {
    next(
      new AppError(
        403,
        'STORE_RESTRICTED',
        `Store is currently ${req.user.storeStatus}`,
      ),
    );
    return;
  }
  next();
}
