import type { Request } from 'express';
import { prisma } from '../db/prisma';

export async function recordAuditLog(params: {
  actorId: string;
  action: string;
  targetType: string;
  targetId?: string | null;
  metadata?: Record<string, unknown>;
  req?: Request;
}): Promise<void> {
  try {
    const ipAddress =
      params.req?.ip ||
      (params.req?.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() ||
      null;

    await prisma.adminLog.create({
      data: {
        actorId: params.actorId,
        action: params.action,
        targetType: params.targetType,
        targetId: params.targetId ?? null,
        metadata: (params.metadata ?? {}) as object,
        ipAddress,
      },
    });
  } catch (err) {
    console.error('[AuditLog] Failed to persist audit log:', err);
  }
}
