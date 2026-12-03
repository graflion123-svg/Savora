import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../db/prisma';
import { authenticate } from '../../middleware/auth';
import { requirePermissions, requireRoles } from '../../middleware/rbac';
import { validateBody } from '../../middleware/validate';
import { recordAuditLog } from '../../middleware/audit';
import { AppError } from '../../middleware/errorHandler';
import { PERMISSIONS, ROLES } from '@savat/shared';

const router = Router();

router.use(authenticate, requireRoles(ROLES.ADMIN, ROLES.MODERATOR));

router.get(
  '/overview',
  requirePermissions(PERMISSIONS.ADMIN_OVERVIEW),
  async (_req, res, next) => {
    try {
      const [
        totalUsers,
        totalSellers,
        verifiedSellers,
        pendingSellers,
        activeStores,
        totalProducts,
        totalPosts,
        totalVideos,
        totalOrders,
        pendingReports,
        suspendedAccounts,
        revenueAgg,
        recentLogs,
      ] = await Promise.all([
        prisma.user.count(),
        prisma.sellerProfile.count(),
        prisma.store.count({ where: { isVerified: true } }),
        prisma.sellerProfile.count({ where: { approvalStatus: 'PENDING' } }),
        prisma.store.count({ where: { status: 'ACTIVE' } }),
        prisma.product.count(),
        prisma.post.count(),
        prisma.video.count(),
        prisma.order.count(),
        prisma.report.count({ where: { status: 'PENDING' } }),
        prisma.user.count({ where: { status: { in: ['SUSPENDED', 'BANNED'] } } }),
        prisma.order.aggregate({
          where: { status: { notIn: ['CANCELLED', 'REFUNDED'] } },
          _sum: { totalUzs: true, commissionUzs: true },
        }),
        prisma.adminLog.findMany({
          orderBy: { createdAt: 'desc' },
          take: 8,
          include: {
            actor: { select: { id: true, fullName: true, username: true } },
          },
        }),
      ]);

      res.json({
        success: true,
        data: {
          metrics: {
            totalUsers,
            totalSellers,
            verifiedSellers,
            unverifiedSellers: Math.max(0, totalSellers - verifiedSellers),
            pendingSellers,
            activeStores,
            totalProducts,
            totalPosts,
            totalVideos,
            totalOrders,
            totalRevenueUzs: Number(revenueAgg._sum.totalUzs ?? 0),
            platformCommissionsUzs: Number(revenueAgg._sum.commissionUzs ?? 0),
            pendingReports,
            suspendedAccounts,
          },
          recentLogs,
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

router.get(
  '/users',
  requirePermissions(PERMISSIONS.ADMIN_USERS),
  async (req, res, next) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      const status = typeof req.query.status === 'string' ? req.query.status : undefined;
      const page = Math.max(1, Number(req.query.page || 1));
      const limit = Math.min(50, Math.max(1, Number(req.query.limit || 20)));

      const where = {
        ...(status ? { status: status as 'ACTIVE' | 'SUSPENDED' | 'BANNED' } : {}),
        ...(q
          ? {
              OR: [
                { fullName: { contains: q, mode: 'insensitive' as const } },
                { username: { contains: q, mode: 'insensitive' as const } },
                { phone: { contains: q } },
                { email: { contains: q, mode: 'insensitive' as const } },
              ],
            }
          : {}),
      };

      const [users, total] = await Promise.all([
        prisma.user.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          skip: (page - 1) * limit,
          take: limit,
          select: {
            id: true,
            fullName: true,
            username: true,
            email: true,
            phone: true,
            status: true,
            phoneVerified: true,
            twoFactorEnabled: true,
            createdAt: true,
            lastActiveAt: true,
            userRoles: { include: { role: { select: { name: true } } } },
            _count: { select: { orders: true, reportsFiled: true } },
          },
        }),
        prisma.user.count({ where }),
      ]);

      res.json({
        success: true,
        data: {
          items: users.map((u) => ({
            ...u,
            roles: u.userRoles.map((ur) => ur.role.name),
          })),
          pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

const updateUserStatusSchema = z.object({
  status: z.enum(['ACTIVE', 'SUSPENDED', 'BANNED']),
  reason: z.string().max(300).optional(),
});

router.patch(
  '/users/:id/status',
  requirePermissions(PERMISSIONS.ADMIN_USERS),
  validateBody(updateUserStatusSchema),
  async (req, res, next) => {
    try {
      const targetId = req.params.id;
      if (targetId === req.user!.id) {
        throw new AppError(400, 'CANNOT_MODIFY_SELF', 'You cannot suspend or ban your own admin account');
      }

      const { status, reason } = req.body as z.infer<typeof updateUserStatusSchema>;

      const updated = await prisma.$transaction(async (tx) => {
        const user = await tx.user.update({
          where: { id: targetId },
          data: { status },
          select: { id: true, username: true, fullName: true, status: true },
        });

        if (status !== 'ACTIVE') {
          await tx.refreshToken.updateMany({
            where: { userId: targetId, revokedAt: null },
            data: { revokedAt: new Date() },
          });
        }
        return user;
      });

      await recordAuditLog({
        actorId: req.user!.id,
        action: `USER_STATUS_${status}`,
        targetType: 'User',
        targetId,
        metadata: { reason: reason ?? null },
        req,
      });

      res.json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  },
);

const updateUserRolesSchema = z.object({
  roles: z.array(z.enum([ROLES.CUSTOMER, ROLES.SELLER, ROLES.MODERATOR, ROLES.ADMIN])).min(1),
});

router.put(
  '/users/:id/roles',
  requirePermissions(PERMISSIONS.ADMIN_USERS),
  validateBody(updateUserRolesSchema),
  async (req, res, next) => {
    try {
      const targetId = req.params.id;
      const { roles } = req.body as z.infer<typeof updateUserRolesSchema>;

      const dbRoles = await prisma.role.findMany({ where: { name: { in: roles } } });
      if (dbRoles.length !== roles.length) {
        throw new AppError(400, 'INVALID_ROLE', 'One or more specified roles do not exist');
      }

      await prisma.$transaction(async (tx) => {
        await tx.userRole.deleteMany({ where: { userId: targetId } });
        await tx.userRole.createMany({
          data: dbRoles.map((r) => ({
            userId: targetId,
            roleId: r.id,
            assignedBy: req.user!.id,
          })),
        });

        // Provision an active SellerProfile + Store if Admin grants SELLER role to an account without one
        if (roles.includes(ROLES.SELLER)) {
          const targetUser = await tx.user.findUnique({
            where: { id: targetId },
            include: { sellerProfile: { include: { store: true } } },
          });

          if (targetUser && !targetUser.sellerProfile) {
            const baseSlug = targetUser.username.toLowerCase().replace(/[^a-z0-9._-]/g, '') || 'store';
            const taken = await tx.store.findUnique({ where: { username: baseSlug } });
            const storeUsername = taken ? `${baseSlug}_${targetUser.id.slice(-4)}` : baseSlug;

            const profile = await tx.sellerProfile.create({
              data: {
                userId: targetUser.id,
                businessName: `${targetUser.fullName} Shop`,
                approvalStatus: 'APPROVED',
                approvedAt: new Date(),
              },
            });

            const store = await tx.store.create({
              data: {
                sellerProfileId: profile.id,
                name: `${targetUser.fullName} Store`,
                username: storeUsername,
                region: 'Tashkent City',
                contactPhone: targetUser.phone,
                contactEmail: targetUser.email,
                status: 'ACTIVE',
              },
            });

            await tx.storeVerification.create({
              data: {
                storeId: store.id,
                phoneStatus: 'APPROVED',
                identityStatus: 'APPROVED',
                businessStatus: 'APPROVED',
                reviewedBy: req.user!.id,
                reviewedAt: new Date(),
              },
            });

            await tx.subscription.create({
              data: {
                sellerProfileId: profile.id,
                plan: 'FREE',
                status: 'ACTIVE',
                priceUzs: 0,
              },
            });
          }
        }
      });

      await recordAuditLog({
        actorId: req.user!.id,
        action: 'USER_ROLES_UPDATED',
        targetType: 'User',
        targetId,
        metadata: { roles },
        req,
      });

      res.json({ success: true, data: { userId: targetId, roles } });
    } catch (err) {
      next(err);
    }
  },
);

router.get(
  '/sellers',
  requirePermissions(PERMISSIONS.ADMIN_SELLERS),
  async (req, res, next) => {
    try {
      const status = typeof req.query.status === 'string' ? req.query.status : undefined;
      const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';

      const sellers = await prisma.sellerProfile.findMany({
        where: {
          ...(status
            ? { approvalStatus: status as 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED' }
            : {}),
          ...(q
            ? {
                OR: [
                  { businessName: { contains: q, mode: 'insensitive' } },
                  { store: { name: { contains: q, mode: 'insensitive' } } },
                  { store: { username: { contains: q, mode: 'insensitive' } } },
                ],
              }
            : {}),
        },
        orderBy: { createdAt: 'desc' },
        include: {
          user: { select: { id: true, fullName: true, username: true, phone: true, email: true } },
          store: {
            include: {
              verification: true,
              _count: { select: { products: true, orders: true, posts: true } },
            },
          },
        },
      });

      res.json({
        success: true,
        data: sellers.map((s) => ({
          ...s,
          store: s.store ? { ...s.store, ratingAvg: Number(s.store.ratingAvg) } : null,
        })),
      });
    } catch (err) {
      next(err);
    }
  },
);

const sellerApprovalSchema = z.object({
  approvalStatus: z.enum(['APPROVED', 'REJECTED', 'SUSPENDED', 'PENDING']),
  isVerified: z.boolean().optional(),
  rejectionReason: z.string().max(400).optional(),
});

router.patch(
  '/sellers/:id/approval',
  requirePermissions(PERMISSIONS.ADMIN_SELLERS),
  validateBody(sellerApprovalSchema),
  async (req, res, next) => {
    try {
      const sellerId = req.params.id;
      const body = req.body as z.infer<typeof sellerApprovalSchema>;

      const seller = await prisma.sellerProfile.findUnique({
        where: { id: sellerId },
        include: { store: true },
      });
      if (!seller) {
        throw new AppError(404, 'SELLER_NOT_FOUND', 'Seller profile not found');
      }

      const nextStoreStatus =
        body.approvalStatus === 'APPROVED'
          ? 'ACTIVE'
          : body.approvalStatus === 'SUSPENDED'
            ? 'SUSPENDED'
            : 'PENDING';

      const updated = await prisma.$transaction(async (tx) => {
        const sp = await tx.sellerProfile.update({
          where: { id: sellerId },
          data: {
            approvalStatus: body.approvalStatus,
            rejectionReason: body.rejectionReason ?? null,
            approvedAt: body.approvalStatus === 'APPROVED' ? new Date() : seller.approvedAt,
            approvedBy: body.approvalStatus === 'APPROVED' ? req.user!.id : seller.approvedBy,
          },
        });

        if (seller.store) {
          await tx.store.update({
            where: { id: seller.store.id },
            data: {
              status: nextStoreStatus,
              ...(body.isVerified !== undefined ? { isVerified: body.isVerified } : {}),
            },
          });
        }

        await tx.notification.create({
          data: {
            userId: seller.userId,
            type: 'SELLER_APPROVAL_CHANGED',
            title: `Seller status updated: ${body.approvalStatus}`,
            body:
              body.approvalStatus === 'APPROVED'
                ? 'Your store is now approved and live on the marketplace!'
                : body.rejectionReason || `Your seller application status is now ${body.approvalStatus}.`,
            linkUrl: '/seller',
          },
        });

        return sp;
      });

      await recordAuditLog({
        actorId: req.user!.id,
        action: `SELLER_${body.approvalStatus}`,
        targetType: 'SellerProfile',
        targetId: sellerId,
        metadata: { isVerified: body.isVerified, rejectionReason: body.rejectionReason ?? null },
        req,
      });

      res.json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  },
);

router.get(
  '/logs',
  requirePermissions(PERMISSIONS.ADMIN_LOGS),
  async (req, res, next) => {
    try {
      const page = Math.max(1, Number(req.query.page || 1));
      const limit = Math.min(100, Math.max(1, Number(req.query.limit || 25)));
      const [logs, total] = await Promise.all([
        prisma.adminLog.findMany({
          orderBy: { createdAt: 'desc' },
          skip: (page - 1) * limit,
          take: limit,
          include: {
            actor: { select: { id: true, fullName: true, username: true } },
          },
        }),
        prisma.adminLog.count(),
      ]);

      res.json({
        success: true,
        data: {
          items: logs,
          pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

router.get(
  '/settings',
  requirePermissions(PERMISSIONS.ADMIN_SETTINGS),
  async (_req, res, next) => {
    try {
      const settings = await prisma.platformSetting.findMany({ orderBy: { key: 'asc' } });
      res.json({ success: true, data: settings });
    } catch (err) {
      next(err);
    }
  },
);

const updateSettingSchema = z.object({
  key: z.string().min(2).max(100),
  value: z.unknown(),
});

router.put(
  '/settings',
  requirePermissions(PERMISSIONS.ADMIN_SETTINGS),
  validateBody(updateSettingSchema),
  async (req, res, next) => {
    try {
      const { key, value } = req.body as z.infer<typeof updateSettingSchema>;
      const saved = await prisma.platformSetting.upsert({
        where: { key },
        update: { value: value as object, updatedBy: req.user!.id },
        create: { key, value: value as object, updatedBy: req.user!.id },
      });

      await recordAuditLog({
        actorId: req.user!.id,
        action: 'PLATFORM_SETTING_UPDATED',
        targetType: 'PlatformSetting',
        targetId: key,
        metadata: { value },
        req,
      });

      res.json({ success: true, data: saved });
    } catch (err) {
      next(err);
    }
  },
);

router.get(
  '/reports',
  requirePermissions(PERMISSIONS.ADMIN_REPORTS),
  async (_req, res, next) => {
    try {
      const [reports, complaints] = await Promise.all([
        prisma.report.findMany({
          orderBy: { createdAt: 'desc' },
          take: 50,
          include: { reporter: { select: { id: true, username: true, fullName: true } } },
        }),
        prisma.complaint.findMany({
          orderBy: { createdAt: 'desc' },
          take: 50,
          include: {
            complainant: { select: { id: true, username: true, fullName: true } },
            store: { select: { id: true, name: true, username: true } },
          },
        }),
      ]);
      res.json({ success: true, data: { reports, complaints } });
    } catch (err) {
      next(err);
    }
  },
);

router.get(
  '/orders',
  requirePermissions(PERMISSIONS.ADMIN_ORDERS),
  async (_req, res, next) => {
    try {
      const orders = await prisma.order.findMany({
        orderBy: { createdAt: 'desc' },
        take: 50,
        include: {
          customer: { select: { id: true, fullName: true, username: true } },
          store: { select: { id: true, name: true, username: true } },
          payment: true,
        },
      });
      res.json({
        success: true,
        data: orders.map((o) => ({
          ...o,
          totalUzs: Number(o.totalUzs),
          commissionUzs: Number(o.commissionUzs),
        })),
      });
    } catch (err) {
      next(err);
    }
  },
);

router.get(
  '/moderation',
  requirePermissions(PERMISSIONS.ADMIN_MODERATION),
  async (_req, res, next) => {
    try {
      const posts = await prisma.post.findMany({
        orderBy: { createdAt: 'desc' },
        take: 40,
        include: {
          store: { select: { id: true, name: true, username: true, isVerified: true } },
          video: true,
        },
      });
      res.json({ success: true, data: posts });
    } catch (err) {
      next(err);
    }
  },
);

export default router;
