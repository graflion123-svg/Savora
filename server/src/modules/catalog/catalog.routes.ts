import { Router } from 'express';
import { prisma } from '../../db/prisma';
import { optionalAuth } from '../../middleware/auth';
import { AppError } from '../../middleware/errorHandler';

const router = Router();

router.get('/categories', async (_req, res, next) => {
  try {
    const categories = await prisma.category.findMany({
      where: { isActive: true, parentId: null },
      orderBy: { sortOrder: 'asc' },
      include: {
        _count: {
          select: { products: { where: { status: 'ACTIVE' } } },
        },
      },
    });
    res.json({ success: true, data: categories });
  } catch (err) {
    next(err);
  }
});

router.get('/stores', optionalAuth, async (req, res, next) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const verifiedOnly = req.query.verifiedOnly === 'true';
    const sort = typeof req.query.sort === 'string' ? req.query.sort : 'popular';
    const minPrice = req.query.minPrice ? Number(req.query.minPrice) : undefined;
    const maxPrice = req.query.maxPrice ? Number(req.query.maxPrice) : undefined;
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(48, Math.max(1, Number(req.query.limit || 18)));

    const where = {
      status: 'ACTIVE' as const,
      ...(verifiedOnly ? { isVerified: true } : {}),
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: 'insensitive' as const } },
              { username: { contains: q, mode: 'insensitive' as const } },
              { description: { contains: q, mode: 'insensitive' as const } },
              {
                products: {
                  some: {
                    status: 'ACTIVE' as const,
                    title: { contains: q, mode: 'insensitive' as const },
                  },
                },
              },
            ],
          }
        : {}),
      ...(category || minPrice !== undefined || maxPrice !== undefined
        ? {
            products: {
              some: {
                status: 'ACTIVE' as const,
                ...(category ? { category: { slug: category } } : {}),
                ...(minPrice !== undefined ? { priceUzs: { gte: minPrice } } : {}),
                ...(maxPrice !== undefined ? { priceUzs: { lte: maxPrice } } : {}),
              },
            },
          }
        : {}),
    };

    const orderBy =
      sort === 'newest'
        ? { createdAt: 'desc' as const }
        : sort === 'rating'
          ? [{ ratingAvg: 'desc' as const }, { followerCount: 'desc' as const }]
          : [{ isFeatured: 'desc' as const }, { followerCount: 'desc' as const }];

    const [stores, total] = await Promise.all([
      prisma.store.findMany({
        where,
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          name: true,
          username: true,
          logoUrl: true,
          coverUrl: true,
          description: true,
          region: true,
          isVerified: true,
          isFeatured: true,
          ratingAvg: true,
          ratingCount: true,
          followerCount: true,
          createdAt: true,
          _count: {
            select: {
              products: { where: { status: 'ACTIVE' } },
              videos: true,
              follows: true,
            },
          },
        },
      }),
      prisma.store.count({ where }),
    ]);

    let followedIds = new Set<string>();
    if (req.user) {
      const follows = await prisma.follow.findMany({
        where: { userId: req.user.id, storeId: { in: stores.map((s) => s.id) } },
        select: { storeId: true },
      });
      followedIds = new Set(follows.map((f) => f.storeId));
    }

    res.json({
      success: true,
      data: {
        items: stores.map((s) => ({
          ...s,
          followerCount: s._count.follows,
          ratingAvg: Number(s.ratingAvg),
          isFollowing: followedIds.has(s.id),
        })),
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.max(1, Math.ceil(total / limit)),
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/stores/:username', optionalAuth, async (req, res, next) => {
  try {
    const username = req.params.username.toLowerCase();
    const store = await prisma.store.findUnique({
      where: { username },
      include: {
        _count: {
          select: {
            products: { where: { status: 'ACTIVE' } },
            videos: true,
            posts: { where: { status: 'PUBLISHED' } },
            follows: true,
          },
        },
        videos: {
          orderBy: { createdAt: 'desc' },
          take: 24,
          include: {
            product: {
              select: { id: true, title: true, priceUzs: true, discountUzs: true },
            },
            post: {
              select: { id: true, caption: true, likeCount: true, commentCount: true, shareCount: true, viewCount: true },
            },
          },
        },
        products: {
          where: { status: { in: ['ACTIVE', 'OUT_OF_STOCK'] } },
          orderBy: [{ isFeatured: 'desc' }, { createdAt: 'desc' }],
          take: 40,
          include: {
            images: { orderBy: { sortOrder: 'asc' }, take: 1 },
            category: { select: { slug: true, nameEn: true, nameUz: true, nameRu: true } },
            inventory: { select: { quantityAvailable: true } },
          },
        },
      },
    });

    if (!store || store.status === 'BANNED') {
      throw new AppError(404, 'STORE_NOT_FOUND', 'Store not found');
    }

    const updatedVisits = await prisma.store.update({
      where: { id: store.id },
      data: { profileVisits: { increment: 1 } },
      select: { profileVisits: true },
    });

    let isFollowing = false;
    if (req.user) {
      const follow = await prisma.follow.findUnique({
        where: { userId_storeId: { userId: req.user.id, storeId: store.id } },
      });
      isFollowing = Boolean(follow);
    }

    res.json({
      success: true,
      data: {
        ...store,
        followerCount: store._count.follows,
        profileVisits: updatedVisits.profileVisits,
        ratingAvg: Number(store.ratingAvg),
        isFollowing,
        products: store.products.map((p) => ({
          ...p,
          priceUzs: Number(p.priceUzs),
          discountUzs: p.discountUzs ? Number(p.discountUzs) : null,
          ratingAvg: Number(p.ratingAvg),
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/products/:id', optionalAuth, async (req, res, next) => {
  try {
    const product = await prisma.product.findUnique({
      where: { id: req.params.id },
      include: {
        store: {
          select: {
            id: true,
            name: true,
            username: true,
            logoUrl: true,
            isVerified: true,
            deliveryInfo: true,
            region: true,
            ratingAvg: true,
          },
        },
        category: true,
        images: { orderBy: { sortOrder: 'asc' } },
        variants: true,
        videos: true,
        inventory: true,
        reviews: {
          orderBy: { createdAt: 'desc' },
          take: 20,
          include: { user: { select: { fullName: true, username: true } } },
        },
      },
    });

    if (!product || product.status === 'REMOVED') {
      throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
    }

    await prisma.product.update({
      where: { id: product.id },
      data: { viewCount: { increment: 1 } },
    });

    let isFavorite = false;
    if (req.user) {
      const fav = await prisma.favorite.findUnique({
        where: { userId_productId: { userId: req.user.id, productId: product.id } },
      });
      isFavorite = Boolean(fav);
    }

    res.json({
      success: true,
      data: {
        ...product,
        priceUzs: Number(product.priceUzs),
        discountUzs: product.discountUzs ? Number(product.discountUzs) : null,
        ratingAvg: Number(product.ratingAvg),
        isFavorite,
        store: { ...product.store, ratingAvg: Number(product.store.ratingAvg) },
        variants: product.variants.map((v) => ({
          ...v,
          priceUzs: v.priceUzs ? Number(v.priceUzs) : null,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/feed', optionalAuth, async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(30, Math.max(1, Number(req.query.limit || 15)));
    const type = typeof req.query.type === 'string' ? req.query.type : undefined;
    const filter = typeof req.query.filter === 'string' ? req.query.filter : undefined;

    let followedStoreIds: string[] = [];
    if (req.user) {
      const follows = await prisma.follow.findMany({
        where: { userId: req.user.id },
        select: { storeId: true },
      });
      followedStoreIds = follows.map((f) => f.storeId);
    }

    const where = {
      status: 'PUBLISHED' as const,
      store: { status: 'ACTIVE' as const },
      ...(type
        ? { type: type as 'VIDEO' | 'PHOTO' | 'MULTI_IMAGE' | 'PROMOTION' | 'DEMO' | 'ANNOUNCEMENT' }
        : {}),
      ...(filter === 'reels' ? { video: { isNot: null } } : {}),
      ...(filter === 'following' && req.user ? { storeId: { in: followedStoreIds } } : {}),
    };

    const [posts, total] = await Promise.all([
      prisma.post.findMany({
        where,
        orderBy: [{ publishedAt: 'desc' }, { createdAt: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
        include: {
          store: {
            select: {
              id: true,
              name: true,
              username: true,
              logoUrl: true,
              isVerified: true,
              followerCount: true,
              _count: { select: { follows: true } },
            },
          },
          product: {
            select: {
              id: true,
              title: true,
              priceUzs: true,
              discountUzs: true,
              images: { orderBy: { sortOrder: 'asc' }, take: 1 },
              inventory: { select: { quantityAvailable: true } },
            },
          },
          video: true,
        },
      }),
      prisma.post.count({ where }),
    ]);

    let likedPostIds = new Set<string>();
    let savedPostIds = new Set<string>();
    const followedSet = new Set(followedStoreIds);

    if (req.user && posts.length > 0) {
      const postIds = posts.map((p) => p.id);
      const [likes, saves] = await Promise.all([
        prisma.like.findMany({
          where: { userId: req.user.id, postId: { in: postIds } },
          select: { postId: true },
        }),
        prisma.favorite.findMany({
          where: { userId: req.user.id, postId: { in: postIds } },
          select: { postId: true },
        }),
      ]);
      likedPostIds = new Set(likes.map((l) => l.postId));
      savedPostIds = new Set(saves.map((s) => s.postId!).filter(Boolean));
    }

    res.json({
      success: true,
      data: {
        items: posts.map((p) => ({
          ...p,
          store: {
            id: p.store.id,
            name: p.store.name,
            username: p.store.username,
            logoUrl: p.store.logoUrl,
            isVerified: p.store.isVerified,
            followerCount: p.store._count.follows,
          },
          isLiked: likedPostIds.has(p.id),
          isSaved: savedPostIds.has(p.id),
          isFollowingStore: followedSet.has(p.store.id),
          product: p.product
            ? {
                ...p.product,
                priceUzs: Number(p.product.priceUzs),
                discountUzs: p.product.discountUzs ? Number(p.product.discountUzs) : null,
              }
            : null,
        })),
        pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/explore', async (req, res, next) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';

    const [categories, trendingStores, newStores, trendingProducts, popularPosts] = await Promise.all([
      prisma.category.findMany({
        where: { isActive: true, parentId: null },
        orderBy: { sortOrder: 'asc' },
      }),
      prisma.store.findMany({
        where: {
          status: 'ACTIVE',
          ...(q ? { name: { contains: q, mode: 'insensitive' } } : {}),
        },
        orderBy: [{ followerCount: 'desc' }, { ratingAvg: 'desc' }],
        take: 6,
        select: {
          id: true,
          name: true,
          username: true,
          logoUrl: true,
          isVerified: true,
          ratingAvg: true,
          followerCount: true,
          region: true,
          _count: { select: { follows: true } },
        },
      }),
      prisma.store.findMany({
        where: { status: 'ACTIVE' },
        orderBy: { createdAt: 'desc' },
        take: 6,
        select: {
          id: true,
          name: true,
          username: true,
          logoUrl: true,
          isVerified: true,
          ratingAvg: true,
          followerCount: true,
          region: true,
          _count: { select: { follows: true } },
        },
      }),
      prisma.product.findMany({
        where: {
          status: 'ACTIVE',
          store: { status: 'ACTIVE' },
          ...(q ? { title: { contains: q, mode: 'insensitive' } } : {}),
        },
        orderBy: [{ salesCount: 'desc' }, { viewCount: 'desc' }],
        take: 12,
        include: {
          images: { orderBy: { sortOrder: 'asc' }, take: 1 },
          store: { select: { name: true, username: true, isVerified: true } },
        },
      }),
      prisma.post.findMany({
        where: {
          status: 'PUBLISHED',
          store: { status: 'ACTIVE' },
        },
        orderBy: [{ likeCount: 'desc' }, { viewCount: 'desc' }],
        take: 8,
        include: {
          store: { select: { name: true, username: true, logoUrl: true, isVerified: true } },
          video: true,
        },
      }),
    ]);

    res.json({
      success: true,
      data: {
        categories,
        trendingStores: trendingStores.map((s) => ({
          ...s,
          followerCount: s._count.follows,
          ratingAvg: Number(s.ratingAvg),
        })),
        newStores: newStores.map((s) => ({
          ...s,
          followerCount: s._count.follows,
          ratingAvg: Number(s.ratingAvg),
        })),
        trendingProducts: trendingProducts.map((p) => ({
          ...p,
          priceUzs: Number(p.priceUzs),
          discountUzs: p.discountUzs ? Number(p.discountUzs) : null,
          ratingAvg: Number(p.ratingAvg),
        })),
        popularPosts,
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
