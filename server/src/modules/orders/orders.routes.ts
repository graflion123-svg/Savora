import { Router } from 'express';
import { z } from 'zod';
import { uzPhoneSchema } from '@savat/shared';
import { prisma } from '../../db/prisma';
import { authenticate } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';
import { AppError } from '../../middleware/errorHandler';

const router = Router();

const createOrderSchema = z.object({
  productId: z.string().min(1),
  variantId: z.string().optional().nullable(),
  quantity: z.coerce.number().int().min(1).max(99).default(1),
  deliveryAddress: z.string().trim().min(4).max(300),
  region: z.string().trim().min(2).max(80).default('Tashkent City'),
  customerPhone: uzPhoneSchema,
  customerNotes: z.string().trim().max(500).optional().nullable(),
});

router.post('/', authenticate, validateBody(createOrderSchema), async (req, res, next) => {
  try {
    const customerId = req.user!.id;
    const body = req.body as z.infer<typeof createOrderSchema>;

    const order = await prisma.$transaction(async (tx) => {
      const product = await tx.product.findUnique({
        where: { id: body.productId },
        include: {
          store: { select: { id: true, status: true, name: true } },
          inventory: true,
          variants: true,
        },
      });

      if (!product || product.status === 'REMOVED' || product.status === 'ARCHIVED') {
        throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
      }
      if (product.store.status !== 'ACTIVE') {
        throw new AppError(400, 'STORE_INACTIVE', 'Store is currently unavailable');
      }
      if (product.status !== 'ACTIVE') {
        throw new AppError(400, 'OUT_OF_STOCK', 'Product is currently out of stock');
      }

      const variant = body.variantId
        ? product.variants.find((v) => v.id === body.variantId)
        : null;
      if (body.variantId && !variant) {
        throw new AppError(400, 'INVALID_VARIANT', 'Selected product variant not found');
      }

      const available = variant
        ? variant.stockQty
        : (product.inventory?.quantityAvailable ?? 0);

      if (available < body.quantity) {
        throw new AppError(400, 'INSUFFICIENT_STOCK', `Only ${available} items left in stock`);
      }

      const unitPriceUzs = variant?.priceUzs
        ? Number(variant.priceUzs)
        : Number(product.discountUzs ?? product.priceUzs);
      const subtotalUzs = unitPriceUzs * body.quantity;
      const commissionUzs = Math.round(subtotalUzs * 0.05);
      const orderNumber = `SAV-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`;

      if (variant) {
        await tx.productVariant.update({
          where: { id: variant.id },
          data: { stockQty: { decrement: body.quantity } },
        });
      }

      if (product.inventory) {
        const nextQty = Math.max(0, product.inventory.quantityAvailable - body.quantity);
        await tx.inventory.update({
          where: { id: product.inventory.id },
          data: { quantityAvailable: nextQty },
        });
        if (!variant && nextQty === 0) {
          await tx.product.update({
            where: { id: product.id },
            data: { status: 'OUT_OF_STOCK' },
          });
        }
      }

      await tx.product.update({
        where: { id: product.id },
        data: { salesCount: { increment: body.quantity } },
      });

      return tx.order.create({
        data: {
          orderNumber,
          customerId,
          storeId: product.storeId,
          status: 'NEW',
          subtotalUzs,
          deliveryFeeUzs: 0,
          totalUzs: subtotalUzs,
          commissionUzs,
          deliveryAddress: body.deliveryAddress,
          region: body.region,
          customerPhone: body.customerPhone,
          customerNotes: body.customerNotes || null,
          items: {
            create: [
              {
                productId: product.id,
                variantId: variant?.id ?? null,
                titleSnap: variant ? `${product.title} (${variant.name})` : product.title,
                unitPriceUzs,
                quantity: body.quantity,
                totalUzs: subtotalUzs,
              },
            ],
          },
        },
        include: {
          store: { select: { id: true, name: true, username: true } },
          items: true,
        },
      });
    });

    res.status(201).json({
      success: true,
      data: {
        ...order,
        subtotalUzs: Number(order.subtotalUzs),
        deliveryFeeUzs: Number(order.deliveryFeeUzs),
        totalUzs: Number(order.totalUzs),
        commissionUzs: Number(order.commissionUzs),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/my', authenticate, async (req, res, next) => {
  try {
    const orders = await prisma.order.findMany({
      where: { customerId: req.user!.id },
      orderBy: { createdAt: 'desc' },
      include: {
        store: { select: { id: true, name: true, username: true, logoUrl: true } },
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
        commissionUzs: Number(o.commissionUzs),
      })),
    });
  } catch (err) {
    next(err);
  }
});

export default router;
