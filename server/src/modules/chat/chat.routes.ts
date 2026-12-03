import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../db/prisma';
import { authenticate } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';
import { AppError } from '../../middleware/errorHandler';
import { getSocketServer } from '../../socket';

const router = Router();

const openConversationSchema = z
  .object({
    storeId: z.string().min(1).optional(),
    storeUsername: z.string().min(1).optional(),
    customerId: z.string().min(1).optional(),
  })
  .refine((d) => Boolean(d.storeId || d.storeUsername || d.customerId), {
    message: 'storeId, storeUsername, or customerId is required',
  });

const sendMessageSchema = z
  .object({
    body: z.string().trim().max(2000).optional().nullable(),
    mediaUrl: z.string().min(1).max(500).optional().nullable(),
    productId: z.string().min(1).optional().nullable(),
  })
  .refine((d) => Boolean((d.body && d.body.trim().length > 0) || d.mediaUrl || d.productId), {
    message: 'Message text, media, or product is required',
  });

const conversationInclude = {
  customer: {
    select: { id: true, fullName: true, username: true, avatarUrl: true },
  },
  store: {
    select: {
      id: true,
      name: true,
      username: true,
      logoUrl: true,
      isVerified: true,
      sellerProfile: { select: { userId: true } },
    },
  },
  messages: {
    orderBy: { createdAt: 'desc' as const },
    take: 1,
    include: {
      sender: { select: { id: true, fullName: true, username: true, avatarUrl: true } },
      product: {
        select: {
          id: true,
          title: true,
          priceUzs: true,
          discountUzs: true,
          images: { orderBy: { sortOrder: 'asc' as const }, take: 1 },
        },
      },
    },
  },
};

function serializeMessage(m: {
  id: string;
  conversationId: string;
  senderId: string;
  type: string;
  body: string | null;
  mediaUrl: string | null;
  productId: string | null;
  orderId: string | null;
  readAt: Date | null;
  createdAt: Date;
  sender: { id: string; fullName: string; username: string; avatarUrl: string | null };
  product?: {
    id: string;
    title: string;
    priceUzs: unknown;
    discountUzs: unknown;
    images: { url: string }[];
  } | null;
}) {
  return {
    ...m,
    product: m.product
      ? {
          id: m.product.id,
          title: m.product.title,
          priceUzs: Number(m.product.priceUzs),
          discountUzs: m.product.discountUzs ? Number(m.product.discountUzs) : null,
          imageUrl: m.product.images[0]?.url ?? null,
        }
      : null,
  };
}

// List conversations for current user as customer or seller
router.get('/conversations', authenticate, async (req, res, next) => {
  try {
    const scope = req.query.scope === 'seller' ? 'seller' : 'customer';

    if (scope === 'seller') {
      if (!req.user!.storeId) {
        throw new AppError(403, 'STORE_REQUIRED', 'Seller store required');
      }
      const conversations = await prisma.conversation.findMany({
        where: { storeId: req.user!.storeId },
        include: conversationInclude,
        orderBy: [{ lastMessageAt: 'desc' }, { updatedAt: 'desc' }],
      });
      res.json({
        success: true,
        data: conversations.map((c) => ({
          ...c,
          messages: c.messages.map(serializeMessage),
        })),
      });
      return;
    }

    const conversations = await prisma.conversation.findMany({
      where: { customerId: req.user!.id },
      include: conversationInclude,
      orderBy: [{ lastMessageAt: 'desc' }, { updatedAt: 'desc' }],
    });

    res.json({
      success: true,
      data: conversations.map((c) => ({
        ...c,
        messages: c.messages.map(serializeMessage),
      })),
    });
  } catch (err) {
    next(err);
  }
});

// Create or open a 1-to-1 conversation between customer and store
router.post('/conversations', authenticate, validateBody(openConversationSchema), async (req, res, next) => {
  try {
    const { storeId, storeUsername, customerId } = req.body as z.infer<typeof openConversationSchema>;

    let targetStoreId = storeId;
    let targetCustomerId = req.user!.id;

    if (customerId) {
      if (!req.user!.storeId) {
        throw new AppError(403, 'STORE_REQUIRED', 'Seller store required');
      }
      targetStoreId = req.user!.storeId;
      targetCustomerId = customerId;
    } else {
      const store = await prisma.store.findFirst({
        where: storeId
          ? { id: storeId, status: 'ACTIVE' }
          : { username: storeUsername!.toLowerCase(), status: 'ACTIVE' },
        select: { id: true },
      });
      if (!store) {
        throw new AppError(404, 'STORE_NOT_FOUND', 'Store not found');
      }
      targetStoreId = store.id;
    }

    const conversation = await prisma.conversation.upsert({
      where: {
        customerId_storeId: {
          customerId: targetCustomerId,
          storeId: targetStoreId!,
        },
      },
      update: {},
      create: {
        customerId: targetCustomerId,
        storeId: targetStoreId!,
      },
      include: conversationInclude,
    });

    res.status(200).json({
      success: true,
      data: {
        ...conversation,
        messages: conversation.messages.map(serializeMessage),
      },
    });
  } catch (err) {
    next(err);
  }
});

async function assertConversationAccess(conversationId: string, userId: string, storeId?: string | null) {
  const convo = await prisma.conversation.findUnique({
    where: { id: conversationId },
    include: {
      customer: { select: { id: true, fullName: true, username: true, avatarUrl: true } },
      store: {
        select: {
          id: true,
          name: true,
          username: true,
          logoUrl: true,
          isVerified: true,
          sellerProfile: { select: { userId: true } },
        },
      },
    },
  });

  if (!convo) {
    throw new AppError(404, 'CONVERSATION_NOT_FOUND', 'Conversation not found');
  }

  const isCustomer = convo.customerId === userId;
  const isSeller = Boolean(storeId && convo.storeId === storeId);

  if (!isCustomer && !isSeller) {
    throw new AppError(403, 'FORBIDDEN', 'You do not have access to this conversation');
  }

  return { convo, isCustomer, isSeller };
}

// Get messages for a conversation and clear unread counter for the viewer
router.get('/conversations/:id/messages', authenticate, async (req, res, next) => {
  try {
    const scope = req.query.scope === 'seller' ? 'seller' : 'customer';
    const { convo, isCustomer, isSeller } = await assertConversationAccess(
      req.params.id,
      req.user!.id,
      req.user!.storeId,
    );

    const viewingAsSeller = scope === 'seller' ? isSeller : !isCustomer && isSeller;

    const messages = await prisma.message.findMany({
      where: { conversationId: convo.id },
      orderBy: { createdAt: 'asc' },
      take: 200,
      include: {
        sender: { select: { id: true, fullName: true, username: true, avatarUrl: true } },
        product: {
          select: {
            id: true,
            title: true,
            priceUzs: true,
            discountUzs: true,
            images: { orderBy: { sortOrder: 'asc' }, take: 1 },
          },
        },
      },
    });

    await prisma.$transaction([
      prisma.message.updateMany({
        where: {
          conversationId: convo.id,
          senderId: { not: req.user!.id },
          readAt: null,
        },
        data: { readAt: new Date() },
      }),
      prisma.conversation.update({
        where: { id: convo.id },
        data: viewingAsSeller ? { sellerUnread: 0 } : { customerUnread: 0 },
      }),
    ]);

    res.json({
      success: true,
      data: messages.map(serializeMessage),
    });
  } catch (err) {
    next(err);
  }
});

// Send a message in a conversation (persists to PostgreSQL & emits via Socket.IO)
router.post('/conversations/:id/messages', authenticate, validateBody(sendMessageSchema), async (req, res, next) => {
  try {
    const { body, mediaUrl, productId } = req.body as z.infer<typeof sendMessageSchema>;
    const scope = req.query.scope === 'seller' ? 'seller' : 'customer';

    const { convo, isCustomer, isSeller } = await assertConversationAccess(
      req.params.id,
      req.user!.id,
      req.user!.storeId,
    );

    if (convo.isBlockedByCustomer || convo.isBlockedBySeller) {
      throw new AppError(403, 'CONVERSATION_BLOCKED', 'This conversation is blocked');
    }

    const sendingAsSeller = scope === 'seller' ? isSeller : !isCustomer && isSeller;

    const messageType = productId ? 'PRODUCT_CARD' : mediaUrl ? 'IMAGE' : 'TEXT';

    const created = await prisma.$transaction(async (tx) => {
      const msg = await tx.message.create({
        data: {
          conversationId: convo.id,
          senderId: req.user!.id,
          type: messageType,
          body: body?.trim() || null,
          mediaUrl: mediaUrl || null,
          productId: productId || null,
        },
        include: {
          sender: { select: { id: true, fullName: true, username: true, avatarUrl: true } },
          product: {
            select: {
              id: true,
              title: true,
              priceUzs: true,
              discountUzs: true,
              images: { orderBy: { sortOrder: 'asc' }, take: 1 },
            },
          },
        },
      });

      await tx.conversation.update({
        where: { id: convo.id },
        data: {
          lastMessageAt: msg.createdAt,
          ...(sendingAsSeller
            ? { customerUnread: { increment: 1 } }
            : { sellerUnread: { increment: 1 } }),
        },
      });

      return msg;
    });

    const serialized = serializeMessage(created);

    const io = getSocketServer();
    if (io) {
      const sellerUserId = convo.store.sellerProfile?.userId;
      let emitter = io.to(`user:${convo.customerId}`);
      if (sellerUserId && sellerUserId !== convo.customerId) {
        emitter = emitter.to(`user:${sellerUserId}`);
      }
      emitter.emit('chat:message', {
        conversationId: convo.id,
        message: serialized,
      });
    }

    res.status(201).json({ success: true, data: serialized });
  } catch (err) {
    next(err);
  }
});

export default router;
