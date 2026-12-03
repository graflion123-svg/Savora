import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../db/prisma';
import { authenticate } from '../../middleware/auth';
import { requireApprovedSeller, requireRoles } from '../../middleware/rbac';
import { validateBody } from '../../middleware/validate';
import { recordAuditLog } from '../../middleware/audit';
import { AppError } from '../../middleware/errorHandler';
import { ROLES, uzPhoneSchema } from '@savat/shared';

const router = Router();

const applySellerSchema = z.object({
  businessName: z.string().min(2).max(120),
  storeName: z.string().min(2).max(100),
  storeUsername: z
    .string()
    .min(3)
    .max(32)
    .regex(/^[a-zA-Z0-9._-]+$/, 'Store username may contain letters, numbers, dots, underscores, hyphens'),
  description: z.string().max(1000).optional(),
  region: z.string().min(2).max(80).default('Tashkent City'),
  taxId: z.string().max(40).optional(),
});

const updateStoreSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  username: z
    .string()
    .min(3)
    .max(32)
    .regex(/^[a-zA-Z0-9._-]+$/)
    .optional(),
  description: z.string().max(1500).nullable().optional(),
  logoUrl: z.string().url().nullable().optional(),
  coverUrl: z.string().url().nullable().optional(),
  contactPhone: uzPhoneSchema.nullable().optional(),
  contactEmail: z.string().email().nullable().optional(),
  telegramHandle: z.string().max(64).nullable().optional(),
  instagramHandle: z.string().max(64).nullable().optional(),
  region: z.string().max(80).optional(),
  address: z.string().max(250).nullable().optional(),
  deliveryInfo: z.string().max(500).nullable().optional(),
  workingHours: z.string().max(200).nullable().optional(),
});

router.post('/apply', authenticate, validateBody(applySellerSchema), async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const body = req.body as z.infer<typeof applySellerSchema>;
    const storeUsername = body.storeUsername.toLowerCase();

    const existingSeller = await prisma.sellerProfile.findUnique({ where: { userId } });
    if (existingSeller) {
      throw new AppError(409, 'SELLER_PROFILE_EXISTS', 'You already have a seller profile');
    }

    const takenStore = await prisma.store.findUnique({ where: { username: storeUsername } });
    if (takenStore) {
      throw new AppError(409, 'STORE_USERNAME_EXISTS', 'Store username is already taken');
    }

    const sellerRole = await prisma.role.findUnique({ where: { name: ROLES.SELLER } });
    if (!sellerRole) {
      throw new AppError(500, 'ROLES_NOT_SEEDED', 'Seller role is missing');
    }

    const created = await prisma.$transaction(async (tx) => {
      await tx.userRole.upsert({
        where: { userId_roleId: { userId, roleId: sellerRole.id } },
        update: {},
        create: { userId, roleId: sellerRole.id },
      });

      const sellerProfile = await tx.sellerProfile.create({
        data: {
          userId,
          businessName: body.businessName.trim(),
          taxId: body.taxId?.trim() || null,
          approvalStatus: 'PENDING',
        },
      });

      const store = await tx.store.create({
        data: {
          sellerProfileId: sellerProfile.id,
          name: body.storeName.trim(),
          username: storeUsername,
          description: body.description?.trim() || null,
          region: body.region,
          contactPhone: req.user!.phone,
          contactEmail: req.user!.email,
          status: 'PENDING',
        },
      });

      await tx.storeVerification.create({
        data: {
          storeId: store.id,
          phoneStatus: 'APPROVED',
        },
      });

      await tx.subscription.create({
        data: {
          sellerProfileId: sellerProfile.id,
          plan: 'FREE',
          status: 'ACTIVE',
          priceUzs: 0,
        },
      });

      return { sellerProfile, store };
    });

    await recordAuditLog({
      actorId: userId,
      action: 'SELLER_APPLIED',
      targetType: 'SellerProfile',
      targetId: created.sellerProfile.id,
      metadata: { storeUsername },
      req,
    });

    res.status(201).json({ success: true, data: created });
  } catch (err) {
    next(err);
  }
});

function toTashkentDateKey(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tashkent',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

router.get('/dashboard', authenticate, requireRoles(ROLES.SELLER), async (req, res, next) => {
  try {
    const storeId = req.user!.storeId;
    if (!storeId) {
      throw new AppError(404, 'STORE_NOT_FOUND', 'Seller store not found');
    }

    const now = new Date();
    const todayKey = toTashkentDateKey(now);
    const monthPrefix = todayKey.slice(0, 7);

    const [
      store,
      sellerProfile,
      totalProducts,
      totalPosts,
      totalConversations,
      actualFollowerCount,
      totalSaves,
      lowStockItems,
      orders,
      postsAggregate,
      productViewsAgg,
      recentOrders,
    ] = await Promise.all([
      prisma.store.findUniqueOrThrow({
        where: { id: storeId },
        include: { verification: true },
      }),
      prisma.sellerProfile.findUniqueOrThrow({
        where: { userId: req.user!.id },
        include: { subscriptions: { orderBy: { createdAt: 'desc' }, take: 1 } },
      }),
      prisma.product.count({ where: { storeId, status: { not: 'REMOVED' } } }),
      prisma.post.count({ where: { storeId, status: { not: 'REMOVED' } } }),
      prisma.conversation.count({ where: { storeId } }),
      prisma.follow.count({ where: { storeId } }),
      prisma.favorite.count({
        where: {
          OR: [{ product: { storeId } }, { post: { storeId } }],
        },
      }),
      prisma.inventory.findMany({
        where: {
          product: { storeId },
          quantityAvailable: { lte: 5 },
        },
        include: { product: { select: { id: true, title: true, sku: true } } },
        take: 10,
      }),
      prisma.order.findMany({
        where: { storeId },
        select: {
          status: true,
          totalUzs: true,
          customerId: true,
          createdAt: true,
        },
      }),
      prisma.post.aggregate({
        where: { storeId, status: { not: 'REMOVED' } },
        _sum: { viewCount: true, likeCount: true, commentCount: true, shareCount: true },
      }),
      prisma.product.aggregate({
        where: { storeId, status: { not: 'REMOVED' } },
        _sum: { viewCount: true },
      }),
      prisma.order.findMany({
        where: { storeId },
        orderBy: { createdAt: 'desc' },
        take: 5,
        include: {
          customer: { select: { id: true, fullName: true, username: true } },
        },
      }),
    ]);

    if (store.followerCount !== actualFollowerCount) {
      await prisma.store.update({
        where: { id: storeId },
        data: { followerCount: actualFollowerCount },
      });
    }

    const completedStatuses = new Set(['DELIVERED', 'ACCEPTED', 'PREPARING', 'SHIPPED']);
    let totalRevenueUzs = 0;
    let pendingRevenueUzs = 0;
    let todayRevenueUzs = 0;
    let monthlyRevenueUzs = 0;
    let pendingOrders = 0;
    let completedOrders = 0;
    let cancelledOrders = 0;
    const customerIds = new Set<string>();

    for (const o of orders) {
      customerIds.add(o.customerId);
      const amount = Number(o.totalUzs);
      const orderDayKey = toTashkentDateKey(o.createdAt);
      if (completedStatuses.has(o.status)) {
        totalRevenueUzs += amount;
        if (orderDayKey === todayKey) todayRevenueUzs += amount;
        if (orderDayKey.startsWith(monthPrefix)) monthlyRevenueUzs += amount;
      } else if (o.status === 'NEW') {
        pendingRevenueUzs += amount;
      }
      if (o.status === 'NEW' || o.status === 'ACCEPTED' || o.status === 'PREPARING' || o.status === 'SHIPPED') {
        pendingOrders += 1;
      }
      if (o.status === 'DELIVERED') completedOrders += 1;
      if (o.status === 'CANCELLED' || o.status === 'REFUNDED') cancelledOrders += 1;
    }

    const productViews = productViewsAgg._sum.viewCount ?? 0;
    const postViews = postsAggregate._sum.viewCount ?? 0;
    const likesCount = postsAggregate._sum.likeCount ?? 0;
    const commentsCount = postsAggregate._sum.commentCount ?? 0;
    const sharesCount = postsAggregate._sum.shareCount ?? 0;
    const postEngagement = likesCount + commentsCount + sharesCount;

    // Build 7-day real revenue & order volume series in Asia/Tashkent time
    const days: { date: string; revenueUzs: number; orders: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 86_400_000);
      const key = toTashkentDateKey(d);
      const dayOrders = orders.filter((o) => toTashkentDateKey(o.createdAt) === key);
      const dayRev = dayOrders
        .filter((o) => completedStatuses.has(o.status))
        .reduce((sum, o) => sum + Number(o.totalUzs), 0);
      days.push({ date: key, revenueUzs: dayRev, orders: dayOrders.length });
    }

    res.json({
      success: true,
      data: {
        approvalStatus: sellerProfile.approvalStatus,
        rejectionReason: sellerProfile.rejectionReason,
        subscriptionPlan: sellerProfile.subscriptionPlan,
        store: {
          id: store.id,
          name: store.name,
          username: store.username,
          status: store.status,
          isVerified: store.isVerified,
          followerCount: actualFollowerCount,
          profileVisits: store.profileVisits,
          ratingAvg: Number(store.ratingAvg),
          verification: store.verification,
        },
        metrics: {
          totalRevenueUzs,
          pendingRevenueUzs,
          todayRevenueUzs,
          monthlyRevenueUzs,
          totalOrders: orders.length,
          pendingOrders,
          completedOrders,
          cancelledOrders,
          totalProducts,
          totalPosts,
          totalCustomers: customerIds.size,
          totalConversations,
          storeFollowers: actualFollowerCount,
          productViews,
          postViews,
          totalViews: productViews + postViews,
          likesCount,
          commentsCount,
          sharesCount,
          totalSaves,
          postEngagement,
        },
        revenueSeries: days,
        lowStockAlerts: lowStockItems,
        recentOrders: recentOrders.map((o) => ({
          ...o,
          totalUzs: Number(o.totalUzs),
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/store', authenticate, requireRoles(ROLES.SELLER), async (req, res, next) => {
  try {
    const storeId = req.user!.storeId!;
    const [store, actualFollowerCount] = await Promise.all([
      prisma.store.findUnique({
        where: { id: storeId },
        include: { verification: true },
      }),
      prisma.follow.count({ where: { storeId } }),
    ]);
    if (!store) throw new AppError(404, 'STORE_NOT_FOUND', 'Store not found');
    res.json({
      success: true,
      data: { ...store, followerCount: actualFollowerCount, ratingAvg: Number(store.ratingAvg) },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/followers', authenticate, requireRoles(ROLES.SELLER), async (req, res, next) => {
  try {
    const storeId = req.user!.storeId;
    if (!storeId) throw new AppError(404, 'STORE_NOT_FOUND', 'Store not found');

    const follows = await prisma.follow.findMany({
      where: { storeId },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            username: true,
            avatarUrl: true,
          },
        },
      },
    });

    res.json({
      success: true,
      data: follows.map((f) => ({
        followedAt: f.createdAt,
        user: f.user,
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/store',
  authenticate,
  requireRoles(ROLES.SELLER),
  validateBody(updateStoreSchema),
  async (req, res, next) => {
    try {
      const storeId = req.user!.storeId;
      if (!storeId) throw new AppError(404, 'STORE_NOT_FOUND', 'Store not found');

      const body = req.body as z.infer<typeof updateStoreSchema>;
      if (body.username) {
        const lower = body.username.toLowerCase();
        const existing = await prisma.store.findFirst({
          where: { username: lower, id: { not: storeId } },
        });
        if (existing) {
          throw new AppError(409, 'STORE_USERNAME_EXISTS', 'Store username is already taken');
        }
        body.username = lower;
      }

      const updated = await prisma.store.update({
        where: { id: storeId },
        data: body,
      });

      res.json({ success: true, data: { ...updated, ratingAvg: Number(updated.ratingAvg) } });
    } catch (err) {
      next(err);
    }
  },
);

function slugifyTitle(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 48);
  return `${base || 'product'}-${Date.now().toString(36)}`;
}

const variantInputSchema = z.object({
  name: z.string().min(1).max(80),
  size: z.string().max(40).optional().nullable(),
  color: z.string().max(40).optional().nullable(),
  sku: z.string().max(60).optional().nullable(),
  priceUzs: z.coerce.number().nonnegative().optional().nullable(),
  stockQty: z.coerce.number().int().nonnegative().default(0),
});

const createProductSchema = z.object({
  title: z.string().min(2).max(140),
  description: z.string().min(2).max(4000),
  priceUzs: z.coerce.number().positive(),
  discountUzs: z.coerce.number().positive().optional().nullable(),
  categoryId: z.string().min(1),
  brand: z.string().max(80).optional().nullable(),
  sku: z.string().max(60).optional().nullable(),
  status: z.enum(['DRAFT', 'ACTIVE', 'OUT_OF_STOCK']).default('ACTIVE'),
  isFeatured: z.boolean().optional().default(false),
  stockQty: z.coerce.number().int().nonnegative().default(10),
  lowStockThreshold: z.coerce.number().int().nonnegative().default(5),
  imageUrls: z.array(z.string().min(1)).max(10).default([]),
  videoUrl: z.string().min(1).optional().nullable(),
  variants: z.array(variantInputSchema).max(30).default([]),
});

const updateProductSchema = createProductSchema.partial();

router.get(
  '/products',
  authenticate,
  requireRoles(ROLES.SELLER),
  requireApprovedSeller,
  async (req, res, next) => {
    try {
      const products = await prisma.product.findMany({
        where: { storeId: req.user!.storeId!, status: { not: 'REMOVED' } },
        orderBy: { createdAt: 'desc' },
        include: {
          category: { select: { id: true, slug: true, nameEn: true, nameUz: true, nameRu: true } },
          images: { orderBy: { sortOrder: 'asc' } },
          variants: true,
          videos: true,
          inventory: true,
        },
      });
      res.json({
        success: true,
        data: products.map((p) => ({
          ...p,
          priceUzs: Number(p.priceUzs),
          discountUzs: p.discountUzs ? Number(p.discountUzs) : null,
          ratingAvg: Number(p.ratingAvg),
          variants: p.variants.map((v) => ({
            ...v,
            priceUzs: v.priceUzs ? Number(v.priceUzs) : null,
          })),
        })),
      });
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  '/products',
  authenticate,
  requireRoles(ROLES.SELLER),
  requireApprovedSeller,
  validateBody(createProductSchema),
  async (req, res, next) => {
    try {
      const storeId = req.user!.storeId!;
      const body = req.body as z.infer<typeof createProductSchema>;

      if (body.discountUzs && body.discountUzs >= body.priceUzs) {
        throw new AppError(400, 'INVALID_DISCOUNT', 'Discount price must be lower than original price');
      }

      const category = await prisma.category.findFirst({
        where: { OR: [{ id: body.categoryId }, { slug: body.categoryId }] },
      });
      if (!category) {
        throw new AppError(400, 'INVALID_CATEGORY', 'Selected category does not exist');
      }

      const totalStock =
        body.variants.length > 0
          ? body.variants.reduce((sum, v) => sum + v.stockQty, 0)
          : body.stockQty;
      const effectiveStatus =
        body.status === 'DRAFT' ? 'DRAFT' : totalStock <= 0 ? 'OUT_OF_STOCK' : 'ACTIVE';

      const created = await prisma.$transaction(async (tx) => {
        const product = await tx.product.create({
          data: {
            storeId,
            categoryId: category.id,
            title: body.title.trim(),
            slug: slugifyTitle(body.title),
            description: body.description.trim(),
            priceUzs: body.priceUzs,
            discountUzs: body.discountUzs ?? null,
            brand: body.brand?.trim() || null,
            sku: body.sku?.trim() || null,
            status: effectiveStatus,
            isFeatured: body.isFeatured ?? false,
            images: {
              create: body.imageUrls.map((url, idx) => ({
                url,
                sortOrder: idx,
              })),
            },
            variants: {
              create: body.variants.map((v) => ({
                name: v.name.trim(),
                size: v.size?.trim() || null,
                color: v.color?.trim() || null,
                sku: v.sku?.trim() || null,
                priceUzs: v.priceUzs ?? null,
                stockQty: v.stockQty,
              })),
            },
            inventory: {
              create: {
                quantityAvailable: totalStock,
                lowStockThreshold: body.lowStockThreshold,
              },
            },
          },
          include: {
            category: true,
            images: { orderBy: { sortOrder: 'asc' } },
            variants: true,
            inventory: true,
          },
        });

        if (body.videoUrl) {
          await tx.video.create({
            data: {
              storeId,
              productId: product.id,
              videoUrl: body.videoUrl,
              aspectRatio: '9:16',
            },
          });
        }

        return product;
      });

      res.status(201).json({
        success: true,
        data: {
          ...created,
          priceUzs: Number(created.priceUzs),
          discountUzs: created.discountUzs ? Number(created.discountUzs) : null,
          ratingAvg: Number(created.ratingAvg),
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

router.patch(
  '/products/:id',
  authenticate,
  requireRoles(ROLES.SELLER),
  requireApprovedSeller,
  validateBody(updateProductSchema),
  async (req, res, next) => {
    try {
      const storeId = req.user!.storeId!;
      const existing = await prisma.product.findFirst({
        where: { id: req.params.id, storeId },
        include: { inventory: true },
      });
      if (!existing) throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found');

      const body = req.body as z.infer<typeof updateProductSchema>;
      const updated = await prisma.$transaction(async (tx) => {
        if (body.imageUrls) {
          await tx.productImage.deleteMany({ where: { productId: existing.id } });
          if (body.imageUrls.length > 0) {
            await tx.productImage.createMany({
              data: body.imageUrls.map((url, idx) => ({
                productId: existing.id,
                url,
                sortOrder: idx,
              })),
            });
          }
        }

        if (body.stockQty !== undefined) {
          await tx.inventory.upsert({
            where: { productId: existing.id },
            update: { quantityAvailable: body.stockQty },
            create: { productId: existing.id, quantityAvailable: body.stockQty },
          });
        }

        const nextStock = body.stockQty ?? existing.inventory?.quantityAvailable ?? 0;
        const nextStatus =
          body.status === 'DRAFT'
            ? 'DRAFT'
            : nextStock <= 0
              ? 'OUT_OF_STOCK'
              : body.status ?? existing.status;

        return tx.product.update({
          where: { id: existing.id },
          data: {
            ...(body.title ? { title: body.title.trim() } : {}),
            ...(body.description ? { description: body.description.trim() } : {}),
            ...(body.priceUzs !== undefined ? { priceUzs: body.priceUzs } : {}),
            ...(body.discountUzs !== undefined ? { discountUzs: body.discountUzs } : {}),
            ...(body.brand !== undefined ? { brand: body.brand } : {}),
            ...(body.sku !== undefined ? { sku: body.sku } : {}),
            ...(body.isFeatured !== undefined ? { isFeatured: body.isFeatured } : {}),
            ...(body.categoryId ? { categoryId: body.categoryId } : {}),
            status: nextStatus,
          },
          include: {
            category: true,
            images: { orderBy: { sortOrder: 'asc' } },
            variants: true,
            inventory: true,
          },
        });
      });

      res.json({
        success: true,
        data: {
          ...updated,
          priceUzs: Number(updated.priceUzs),
          discountUzs: updated.discountUzs ? Number(updated.discountUzs) : null,
          ratingAvg: Number(updated.ratingAvg),
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

router.delete(
  '/products/:id',
  authenticate,
  requireRoles(ROLES.SELLER),
  requireApprovedSeller,
  async (req, res, next) => {
    try {
      const storeId = req.user!.storeId!;
      const existing = await prisma.product.findFirst({
        where: { id: req.params.id, storeId },
      });
      if (!existing) throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found');

      await prisma.product.delete({ where: { id: existing.id } });
      res.json({ success: true, data: { deleted: true } });
    } catch (err) {
      next(err);
    }
  },
);

const createPostSchema = z.object({
  type: z.enum(['VIDEO', 'PHOTO', 'MULTI_IMAGE', 'PROMOTION', 'DEMO', 'ANNOUNCEMENT']).default('VIDEO'),
  caption: z.string().max(2000).optional().nullable(),
  hashtags: z.array(z.string().max(40)).max(20).default([]),
  mediaUrls: z.array(z.string().min(1)).max(10).default([]),
  videoUrl: z.string().min(1).optional().nullable(),
  thumbnailUrl: z.string().min(1).optional().nullable(),
  productId: z.string().optional().nullable(),
  status: z.enum(['DRAFT', 'SCHEDULED', 'PUBLISHED']).default('PUBLISHED'),
  scheduledAt: z.string().datetime().optional().nullable(),
});

const updatePostSchema = z.object({
  caption: z.string().max(2000).optional().nullable(),
  hashtags: z.array(z.string().max(40)).max(20).optional(),
  productId: z.string().optional().nullable(),
  status: z.enum(['DRAFT', 'SCHEDULED', 'PUBLISHED']).optional(),
});

router.get(
  '/posts',
  authenticate,
  requireRoles(ROLES.SELLER),
  requireApprovedSeller,
  async (req, res, next) => {
    try {
      const posts = await prisma.post.findMany({
        where: { storeId: req.user!.storeId!, status: { not: 'REMOVED' } },
        orderBy: { createdAt: 'desc' },
        include: {
          product: {
            select: {
              id: true,
              title: true,
              priceUzs: true,
              discountUzs: true,
              images: { orderBy: { sortOrder: 'asc' }, take: 1 },
            },
          },
          video: true,
        },
      });
      res.json({
        success: true,
        data: posts.map((p) => ({
          ...p,
          product: p.product
            ? {
                ...p.product,
                priceUzs: Number(p.product.priceUzs),
                discountUzs: p.product.discountUzs ? Number(p.product.discountUzs) : null,
              }
            : null,
        })),
      });
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  '/posts',
  authenticate,
  requireRoles(ROLES.SELLER),
  requireApprovedSeller,
  validateBody(createPostSchema),
  async (req, res, next) => {
    try {
      const storeId = req.user!.storeId!;
      const body = req.body as z.infer<typeof createPostSchema>;

      if (body.productId) {
        const ownProduct = await prisma.product.findFirst({
          where: { id: body.productId, storeId },
        });
        if (!ownProduct) {
          throw new AppError(400, 'INVALID_PRODUCT', 'Attached product does not belong to your store');
        }
      }

      if ((body.type === 'VIDEO' || body.type === 'DEMO') && !body.videoUrl && body.mediaUrls.length === 0) {
        throw new AppError(400, 'MEDIA_REQUIRED', 'Please upload a video or image for this post');
      }

      const cleanedTags = body.hashtags
        .map((t) => t.replace(/^#/, '').trim().toLowerCase())
        .filter(Boolean);

      const created = await prisma.$transaction(async (tx) => {
        const post = await tx.post.create({
          data: {
            storeId,
            productId: body.productId || null,
            type: body.type,
            caption: body.caption?.trim() || null,
            hashtags: cleanedTags,
            mediaUrls: body.mediaUrls,
            status: body.status,
            scheduledAt: body.scheduledAt ? new Date(body.scheduledAt) : null,
            publishedAt: body.status === 'PUBLISHED' ? new Date() : null,
          },
        });

        if (body.videoUrl) {
          await tx.video.create({
            data: {
              storeId,
              postId: post.id,
              productId: body.productId || null,
              videoUrl: body.videoUrl,
              thumbnailUrl: body.thumbnailUrl || null,
              aspectRatio: '9:16',
              processingStatus: 'READY',
            },
          });
        }

        return tx.post.findUniqueOrThrow({
          where: { id: post.id },
          include: {
            product: { select: { id: true, title: true, priceUzs: true, discountUzs: true } },
            video: true,
          },
        });
      });

      res.status(201).json({ success: true, data: created });
    } catch (err) {
      next(err);
    }
  },
);

router.patch(
  '/posts/:id',
  authenticate,
  requireRoles(ROLES.SELLER),
  requireApprovedSeller,
  validateBody(updatePostSchema),
  async (req, res, next) => {
    try {
      const storeId = req.user!.storeId!;
      const existing = await prisma.post.findFirst({
        where: { id: req.params.id, storeId },
      });
      if (!existing) throw new AppError(404, 'POST_NOT_FOUND', 'Post not found');

      const body = req.body as z.infer<typeof updatePostSchema>;
      const updated = await prisma.post.update({
        where: { id: existing.id },
        data: {
          ...(body.caption !== undefined ? { caption: body.caption?.trim() || null } : {}),
          ...(body.hashtags
            ? {
                hashtags: body.hashtags
                  .map((t) => t.replace(/^#/, '').trim().toLowerCase())
                  .filter(Boolean),
              }
            : {}),
          ...(body.productId !== undefined ? { productId: body.productId || null } : {}),
          ...(body.status
            ? {
                status: body.status,
                ...(body.status === 'PUBLISHED' && !existing.publishedAt
                  ? { publishedAt: new Date() }
                  : {}),
              }
            : {}),
        },
        include: {
          product: { select: { id: true, title: true, priceUzs: true, discountUzs: true } },
          video: true,
        },
      });

      res.json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  },
);

router.delete(
  '/posts/:id',
  authenticate,
  requireRoles(ROLES.SELLER),
  requireApprovedSeller,
  async (req, res, next) => {
    try {
      const storeId = req.user!.storeId!;
      const existing = await prisma.post.findFirst({
        where: { id: req.params.id, storeId },
      });
      if (!existing) throw new AppError(404, 'POST_NOT_FOUND', 'Post not found');

      await prisma.post.delete({ where: { id: existing.id } });
      res.json({ success: true, data: { deleted: true } });
    } catch (err) {
      next(err);
    }
  },
);

router.get(
  '/orders',
  authenticate,
  requireRoles(ROLES.SELLER),
  requireApprovedSeller,
  async (req, res, next) => {
    try {
      const orders = await prisma.order.findMany({
        where: { storeId: req.user!.storeId! },
        orderBy: { createdAt: 'desc' },
        include: {
          customer: { select: { id: true, fullName: true, username: true, phone: true } },
          items: true,
        },
      });
      res.json({
        success: true,
        data: orders.map((o) => ({
          ...o,
          subtotalUzs: Number(o.subtotalUzs),
          deliveryFeeUzs: Number(o.deliveryFeeUzs),
          totalUzs: Number(o.totalUzs),
          items: o.items.map((item) => ({
            ...item,
            unitPriceUzs: Number(item.unitPriceUzs),
            totalUzs: Number(item.totalUzs),
          })),
        })),
      });
    } catch (err) {
      next(err);
    }
  },
);

const updateOrderStatusSchema = z.object({
  status: z.enum(['ACCEPTED', 'PREPARING', 'SHIPPED', 'DELIVERED', 'CANCELLED', 'REFUNDED']),
  cancelReason: z.string().trim().max(300).optional(),
});

router.patch(
  '/orders/:id/status',
  authenticate,
  requireRoles(ROLES.SELLER),
  requireApprovedSeller,
  validateBody(updateOrderStatusSchema),
  async (req, res, next) => {
    try {
      const storeId = req.user!.storeId!;
      const body = req.body as z.infer<typeof updateOrderStatusSchema>;

      const existing = await prisma.order.findFirst({
        where: { id: req.params.id, storeId },
        include: { items: true },
      });
      if (!existing) {
        throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found');
      }

      if (existing.status === 'CANCELLED' || existing.status === 'REFUNDED') {
        throw new AppError(400, 'ORDER_CLOSED', 'Cancelled or refunded orders cannot be modified');
      }

      const isCancelling = body.status === 'CANCELLED' || body.status === 'REFUNDED';

      const updated = await prisma.$transaction(async (tx) => {
        if (isCancelling) {
          for (const item of existing.items) {
            if (item.variantId) {
              await tx.productVariant.update({
                where: { id: item.variantId },
                data: { stockQty: { increment: item.quantity } },
              });
            }
            const inv = await tx.inventory.findUnique({ where: { productId: item.productId } });
            if (inv) {
              await tx.inventory.update({
                where: { id: inv.id },
                data: { quantityAvailable: { increment: item.quantity } },
              });
              await tx.product.updateMany({
                where: { id: item.productId, status: 'OUT_OF_STOCK' },
                data: { status: 'ACTIVE' },
              });
            }
            const prod = await tx.product.findUnique({
              where: { id: item.productId },
              select: { salesCount: true },
            });
            if (prod) {
              await tx.product.update({
                where: { id: item.productId },
                data: { salesCount: Math.max(0, prod.salesCount - item.quantity) },
              });
            }
          }
        }

        return tx.order.update({
          where: { id: existing.id },
          data: {
            status: body.status,
            ...(body.cancelReason ? { cancelReason: body.cancelReason } : {}),
          },
          include: {
            customer: { select: { id: true, fullName: true, username: true, phone: true } },
            items: true,
          },
        });
      });

      res.json({
        success: true,
        data: {
          ...updated,
          subtotalUzs: Number(updated.subtotalUzs),
          deliveryFeeUzs: Number(updated.deliveryFeeUzs),
          totalUzs: Number(updated.totalUzs),
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

router.get(
  '/conversations',
  authenticate,
  requireRoles(ROLES.SELLER),
  requireApprovedSeller,
  async (req, res, next) => {
    try {
      const conversations = await prisma.conversation.findMany({
        where: { storeId: req.user!.storeId! },
        orderBy: { lastMessageAt: 'desc' },
        include: {
          customer: { select: { id: true, fullName: true, username: true, avatarUrl: true } },
          messages: { orderBy: { createdAt: 'desc' }, take: 1 },
        },
      });
      res.json({ success: true, data: conversations });
    } catch (err) {
      next(err);
    }
  },
);

export default router;
