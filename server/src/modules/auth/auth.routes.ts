import { Router } from 'express';
import { z } from 'zod';
import { uzPhoneSchema } from '@savat/shared';
import { authenticate } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';
import { recordAuditLog } from '../../middleware/audit';
import * as authService from './auth.service';

const router = Router();

const registerSchema = z.object({
  fullName: z.string().min(2).max(100),
  username: z
    .string()
    .min(3)
    .max(32)
    .regex(/^[a-zA-Z0-9._]+$/, 'Username may contain letters, numbers, dots, and underscores'),
  phone: uzPhoneSchema,
  email: z.string().email().optional().or(z.literal('')),
  password: z.string().min(8).max(128),
  preferredLanguage: z.enum(['uz', 'ru']).optional(),
  accountType: z.enum(['CUSTOMER', 'SELLER']).optional(),
  businessName: z.string().min(2).max(120).optional(),
  storeName: z.string().min(2).max(100).optional(),
  storeUsername: z
    .string()
    .min(3)
    .max(32)
    .regex(/^[a-zA-Z0-9._-]+$/)
    .optional(),
});

const loginSchema = z.object({
  identifier: z.string().min(2),
  password: z.string().min(1),
  totpCode: z.string().optional(),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(10),
});

const otpVerifySchema = z.object({
  code: z.string().regex(/^\d{6}$/, 'Code must be 6 digits'),
});

const twoFactorCodeSchema = z.object({
  code: z.string().regex(/^\d{6}$/, 'Code must be 6 digits'),
});

const twoFactorDisableSchema = z.object({
  password: z.string().min(1),
});

function getReqMeta(req: { headers: Record<string, string | string[] | undefined>; ip?: string }) {
  return {
    userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : undefined,
    ipAddress: req.ip,
  };
}

router.post('/register', validateBody(registerSchema), async (req, res, next) => {
  try {
    const result = await authService.registerUser(req.body, getReqMeta(req));
    res.status(201).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

router.post('/login', validateBody(loginSchema), async (req, res, next) => {
  try {
    const result = await authService.loginUser(req.body, getReqMeta(req));
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

router.post('/refresh', validateBody(refreshSchema), async (req, res, next) => {
  try {
    const result = await authService.refreshSession(req.body.refreshToken, getReqMeta(req));
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', async (req, res, next) => {
  try {
    await authService.logoutSession(req.body?.refreshToken);
    res.json({ success: true, data: { loggedOut: true } });
  } catch (err) {
    next(err);
  }
});

router.get('/me', authenticate, async (req, res, next) => {
  try {
    const user = await authService.getAuthMe(req.user!.id);
    res.json({ success: true, data: user });
  } catch (err) {
    next(err);
  }
});

router.post('/phone/send-otp', authenticate, async (req, res, next) => {
  try {
    const data = await authService.sendPhoneOtp(req.user!.id);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.post('/phone/verify-otp', authenticate, validateBody(otpVerifySchema), async (req, res, next) => {
  try {
    const data = await authService.verifyPhoneOtp(req.user!.id, req.body.code);
    await recordAuditLog({
      actorId: req.user!.id,
      action: 'USER_PHONE_VERIFIED',
      targetType: 'User',
      targetId: req.user!.id,
      req,
    });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.post('/2fa/setup', authenticate, async (req, res, next) => {
  try {
    const data = await authService.setupTwoFactor(req.user!.id);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.post('/2fa/enable', authenticate, validateBody(twoFactorCodeSchema), async (req, res, next) => {
  try {
    const data = await authService.enableTwoFactor(req.user!.id, req.body.code);
    await recordAuditLog({
      actorId: req.user!.id,
      action: 'USER_2FA_ENABLED',
      targetType: 'User',
      targetId: req.user!.id,
      req,
    });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.post('/2fa/disable', authenticate, validateBody(twoFactorDisableSchema), async (req, res, next) => {
  try {
    const data = await authService.disableTwoFactor(req.user!.id, req.body.password);
    await recordAuditLog({
      actorId: req.user!.id,
      action: 'USER_2FA_DISABLED',
      targetType: 'User',
      targetId: req.user!.id,
      req,
    });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

export default router;
