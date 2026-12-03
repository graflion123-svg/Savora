import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../db/prisma';
import { authenticate, optionalAuth } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';
import { AppError } from '../../middleware/errorHandler';

const router = Router();

router.post('/posts/:id/like', authenticate, async (req, res, next) => {
  try {
    const postId = req.params.id;
    const userId = req.user!.id;

    const post = await prisma.post.findUnique({ where: { id: postId } });
    if (!post) throw new AppError(404, 'POST_NOT_FOUND', 'Post not found');

    const existing = await prisma.like.findUnique({
      where: { userId_postId: { userId, postId } },
    });

    const result = await prisma.$transaction(async (tx) => {
      if (existing) {
        await tx.like.delete({ where: { id: existing.id } });
        const updated = await tx.post.update({
          where: { id: postId },
          data: { likeCount: { decrement: 1 } },
          select: { likeCount: true },
        });
        return { liked: false, likeCount: Math.max(0, updated.likeCount) };
      } else {
        await tx.like.create({ data: { userId, postId } });
        const updated = await tx.post.update({
          where: { id: postId },
          data: { likeCount: { increment: 1 } },
          select: { likeCount: true },
        });
        return { liked: true, likeCount: updated.likeCount };
      }
    });

    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

router.post('/posts/:id/save', authenticate, async (req, res, next) => {
  try {
    const postId = req.params.id;
    const userId = req.user!.id;

    const post = await prisma.post.findUnique({ where: { id: postId } });
    if (!post) throw new AppError(404, 'POST_NOT_FOUND', 'Post not found');

    const existing = await prisma.favorite.findUnique({
      where: { userId_postId: { userId, postId } },
    });

    if (existing) {
      await prisma.favorite.delete({ where: { id: existing.id } });
      res.json({ success: true, data: { saved: false } });
    } else {
      await prisma.favorite.create({ data: { userId, postId } });
      res.json({ success: true, data: { saved: true } });
    }
  } catch (err) {
    next(err);
  }
});

router.post('/posts/:id/share', async (req, res, next) => {
  try {
    const updated = await prisma.post.update({
      where: { id: req.params.id },
      data: { shareCount: { increment: 1 } },
      select: { shareCount: true },
    });
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
});

router.post('/posts/:id/view', async (req, res, next) => {
  try {
    const post = await prisma.post.update({
      where: { id: req.params.id },
      data: { viewCount: { increment: 1 } },
      include: { video: true },
    });
    if (post.video) {
      await prisma.video.update({
        where: { id: post.video.id },
        data: { viewCount: { increment: 1 } },
      });
    }
    res.json({ success: true, data: { viewCount: post.viewCount } });
  } catch (err) {
    next(err);
  }
});

router.get('/posts/:id/comments', optionalAuth, async (req, res, next) => {
  try {
    const comments = await prisma.comment.findMany({
      where: { postId: req.params.id, isRemoved: false, parentId: null },
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: {
        user: { select: { id: true, fullName: true, username: true, avatarUrl: true } },
      },
    });
    res.json({ success: true, data: comments });
  } catch (err) {
    next(err);
  }
});

const commentSchema = z.object({
  body: z.string().trim().min(1).max(600),
});

router.post('/posts/:id/comments', authenticate, validateBody(commentSchema), async (req, res, next) => {
  try {
    const postId = req.params.id;
    const post = await prisma.post.findUnique({ where: { id: postId } });
    if (!post) throw new AppError(404, 'POST_NOT_FOUND', 'Post not found');

    const created = await prisma.$transaction(async (tx) => {
      const comment = await tx.comment.create({
        data: {
          userId: req.user!.id,
          postId,
          body: req.body.body,
        },
        include: {
          user: { select: { id: true, fullName: true, username: true, avatarUrl: true } },
        },
      });
      await tx.post.update({
        where: { id: postId },
        data: { commentCount: { increment: 1 } },
      });
      return comment;
    });

    res.status(201).json({ success: true, data: created });
  } catch (err) {
    next(err);
  }
});

router.post('/stores/:storeId/follow', authenticate, async (req, res, next) => {
  try {
    const storeId = req.params.storeId;
    const userId = req.user!.id;

    const store = await prisma.store.findUnique({ where: { id: storeId } });
    if (!store) throw new AppError(404, 'STORE_NOT_FOUND', 'Store not found');

    const existing = await prisma.follow.findUnique({
      where: { userId_storeId: { userId, storeId } },
    });

    const result = await prisma.$transaction(async (tx) => {
      if (existing) {
        await tx.follow.delete({ where: { id: existing.id } });
        const updated = await tx.store.update({
          where: { id: storeId },
          data: { followerCount: { decrement: 1 } },
          select: { followerCount: true },
        });
        return { following: false, followerCount: Math.max(0, updated.followerCount) };
      } else {
        await tx.follow.create({ data: { userId, storeId } });
        const updated = await tx.store.update({
          where: { id: storeId },
          data: { followerCount: { increment: 1 } },
          select: { followerCount: true },
        });
        return { following: true, followerCount: updated.followerCount };
      }
    });

    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

router.post('/products/:id/favorite', authenticate, async (req, res, next) => {
  try {
    const productId = req.params.id;
    const userId = req.user!.id;
    const existing = await prisma.favorite.findUnique({
      where: { userId_productId: { userId, productId } },
    });

    if (existing) {
      await prisma.favorite.delete({ where: { id: existing.id } });
      res.json({ success: true, data: { saved: false } });
    } else {
      await prisma.favorite.create({ data: { userId, productId } });
      res.json({ success: true, data: { saved: true } });
    }
  } catch (err) {
    next(err);
  }
});

const reportSchema = z.object({
  targetType: z.enum(['POST', 'VIDEO', 'COMMENT', 'PRODUCT', 'STORE', 'USER']),
  targetId: z.string().min(1),
  reason: z.string().min(2).max(160),
  details: z.string().max(1000).optional(),
});

router.post('/report', authenticate, validateBody(reportSchema), async (req, res, next) => {
  try {
    const report = await prisma.report.create({
      data: {
        reporterId: req.user!.id,
        targetType: req.body.targetType,
        targetId: req.body.targetId,
        reason: req.body.reason,
        details: req.body.details ?? null,
      },
    });
    res.status(201).json({ success: true, data: report });
  } catch (err) {
    next(err);
  }
});

export default router;
