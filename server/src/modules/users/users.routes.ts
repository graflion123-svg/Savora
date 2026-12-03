import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../db/prisma';
import { authenticate } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';
import { AppError } from '../../middleware/errorHandler';

const router = Router();

const updateProfileSchema = z.object({
  fullName: z.string().min(2).max(100).optional(),
  username: z
    .string()
    .min(3)
    .max(32)
    .regex(/^[a-zA-Z0-9._]+$/)
    .optional(),
  email: z.string().email().nullable().optional(),
  avatarUrl: z.string().url().nullable().optional(),
  preferredLanguage: z.enum(['uz', 'ru']).optional(),
  notifyInApp: z.boolean().optional(),
  notifyTelegram: z.boolean().optional(),
  telegramChatId: z.string().max(64).nullable().optional(),
  isProfilePublic: z.boolean().optional(),
});

router.get('/me', authenticate, async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const [user, counts] = await Promise.all([
      prisma.user.findUniqueOrThrow({
        where: { id: userId },
        select: {
          id: true,
          fullName: true,
          username: true,
          email: true,
          phone: true,
          avatarUrl: true,
          status: true,
          phoneVerified: true,
          twoFactorEnabled: true,
          preferredLanguage: true,
          notifyInApp: true,
          notifyTelegram: true,
          telegramChatId: true,
          isProfilePublic: true,
          createdAt: true,
          lastActiveAt: true,
        },
      }),
      prisma.$transaction([
        prisma.follow.count({ where: { userId } }),
        prisma.like.count({ where: { userId } }),
        prisma.favorite.count({ where: { userId, productId: { not: null } } }),
        prisma.favorite.count({ where: { userId, postId: { not: null } } }),
        prisma.order.count({ where: { customerId: userId } }),
        prisma.review.count({ where: { userId } }),
      ]),
    ]);

    res.json({
      success: true,
      data: {
        ...user,
        stats: {
          followedStores: counts[0],
          likedPosts: counts[1],
          savedProducts: counts[2],
          savedPosts: counts[3],
          orders: counts[4],
          reviews: counts[5],
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/me', authenticate, validateBody(updateProfileSchema), async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const data = req.body as z.infer<typeof updateProfileSchema>;

    if (data.username) {
      const normalized = data.username.toLowerCase();
      const taken = await prisma.user.findFirst({
        where: { username: normalized, id: { not: userId } },
      });
      if (taken) {
        throw new AppError(409, 'USERNAME_EXISTS', 'Username is already taken');
      }
      data.username = normalized;
    }

    if (data.email) {
      const normalizedEmail = data.email.toLowerCase();
      const taken = await prisma.user.findFirst({
        where: { email: normalizedEmail, id: { not: userId } },
      });
      if (taken) {
        throw new AppError(409, 'EMAIL_EXISTS', 'Email is already in use');
      }
      data.email = normalizedEmail;
    }

    const updated = await prisma.user.update({
      where: { id: userId },
      data,
      select: {
        id: true,
        fullName: true,
        username: true,
        email: true,
        phone: true,
        avatarUrl: true,
        preferredLanguage: true,
        notifyInApp: true,
        notifyTelegram: true,
        telegramChatId: true,
        isProfilePublic: true,
      },
    });

    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
});

router.get('/me/activity', authenticate, async (req, res, next) => {
  try {
    const history = await prisma.loginHistory.findMany({
      where: { userId: req.user!.id },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    res.json({ success: true, data: history });
  } catch (err) {
    next(err);
  }
});

router.get('/me/notifications', authenticate, async (req, res, next) => {
  try {
    const notifications = await prisma.notification.findMany({
      where: { userId: req.user!.id },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });
    res.json({ success: true, data: notifications });
  } catch (err) {
    next(err);
  }
});

router.get('/me/chats', authenticate, async (req, res, next) => {
  try {
    const conversations = await prisma.conversation.findMany({
      where: { customerId: req.user!.id },
      include: {
        store: {
          select: {
            id: true,
            name: true,
            username: true,
            logoUrl: true,
            isVerified: true,
          },
        },
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
      orderBy: { lastMessageAt: 'desc' },
    });
    res.json({ success: true, data: conversations });
  } catch (err) {
    next(err);
  }
});

router.get('/me/follows', authenticate, async (req, res, next) => {
  try {
    const follows = await prisma.follow.findMany({
      where: { userId: req.user!.id },
      orderBy: { createdAt: 'desc' },
      include: {
        store: {
          select: {
            id: true,
            name: true,
            username: true,
            logoUrl: true,
            description: true,
            region: true,
            isVerified: true,
            ratingAvg: true,
            followerCount: true,
            _count: { select: { follows: true } },
          },
        },
      },
    });

    res.json({
      success: true,
      data: follows.map((f) => ({
        followedAt: f.createdAt,
        store: {
          id: f.store.id,
          name: f.store.name,
          username: f.store.username,
          logoUrl: f.store.logoUrl,
          description: f.store.description,
          region: f.store.region,
          isVerified: f.store.isVerified,
          followerCount: f.store._count.follows,
          ratingAvg: Number(f.store.ratingAvg),
        },
      })),
    });
  } catch (err) {
    next(err);
  }
});

export default router;
