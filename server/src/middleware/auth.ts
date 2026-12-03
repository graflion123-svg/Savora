import type { NextFunction, Request, Response } from 'express';
import { prisma } from '../db/prisma';
import { verifyAccessToken } from '../utils/jwt';
import { AppError } from './errorHandler';
import { resolvePermissionsForRoles, type Permission, type RoleName } from '@savat/shared';

export interface AuthenticatedRequestUser {
  id: string;
  username: string;
  fullName: string;
  phone: string;
  email: string | null;
  status: 'ACTIVE' | 'SUSPENDED' | 'BANNED';
  roles: RoleName[];
  permissions: Permission[];
  sellerProfileId: string | null;
  sellerApprovalStatus: 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED' | null;
  storeId: string | null;
  storeStatus: 'ACTIVE' | 'PENDING' | 'SUSPENDED' | 'BANNED' | null;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedRequestUser;
    }
  }
}

async function loadUserContext(userId: string): Promise<AuthenticatedRequestUser | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      userRoles: { include: { role: true } },
      sellerProfile: { include: { store: true } },
    },
  });

  if (!user) return null;

  const roles = user.userRoles.map((ur) => ur.role.name as RoleName);
  const rolePerms = user.userRoles.flatMap((ur) => ur.role.permissions as Permission[]);
  const permissions = Array.from(new Set([...resolvePermissionsForRoles(roles), ...rolePerms]));

  return {
    id: user.id,
    username: user.username,
    fullName: user.fullName,
    phone: user.phone,
    email: user.email,
    status: user.status,
    roles,
    permissions,
    sellerProfileId: user.sellerProfile?.id ?? null,
    sellerApprovalStatus: user.sellerProfile?.approvalStatus ?? null,
    storeId: user.sellerProfile?.store?.id ?? null,
    storeStatus: user.sellerProfile?.store?.status ?? null,
  };
}

export async function authenticate(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

    if (!token) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication token is required');
    }

    let payload;
    try {
      payload = verifyAccessToken(token);
    } catch {
      throw new AppError(401, 'INVALID_TOKEN', 'Invalid or expired access token');
    }

    const userCtx = await loadUserContext(payload.sub);
    if (!userCtx) {
      throw new AppError(401, 'USER_NOT_FOUND', 'Account no longer exists');
    }

    if (userCtx.status === 'BANNED') {
      throw new AppError(403, 'ACCOUNT_BANNED', 'Your account has been permanently banned');
    }
    if (userCtx.status === 'SUSPENDED') {
      throw new AppError(403, 'ACCOUNT_SUSPENDED', 'Your account is temporarily suspended');
    }

    req.user = userCtx;
    next();
  } catch (err) {
    next(err);
  }
}

export async function optionalAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    if (!token) {
      next();
      return;
    }

    const payload = verifyAccessToken(token);
    const userCtx = await loadUserContext(payload.sub);
    if (userCtx && userCtx.status === 'ACTIVE') {
      req.user = userCtx;
    }
    next();
  } catch {
    next();
  }
}
