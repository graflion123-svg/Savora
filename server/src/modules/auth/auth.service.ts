import crypto from 'node:crypto';
import { prisma } from '../../db/prisma';
import { AppError } from '../../middleware/errorHandler';
import { hashPassword, verifyPassword } from '../../utils/password';
import {
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../../utils/jwt';
import { buildOtpAuthUri, generateTotpSecret, verifyTotpCode } from '../../utils/totp';
import {
  normalizeUzPhone,
  resolvePermissionsForRoles,
  ROLES,
  type AuthUserDTO,
  type Permission,
  type RoleName,
  type SupportedLocale,
} from '@savat/shared';

function toAuthUserDTO(user: {
  id: string;
  fullName: string;
  username: string;
  email: string | null;
  phone: string;
  avatarUrl: string | null;
  status: 'ACTIVE' | 'SUSPENDED' | 'BANNED';
  phoneVerified: boolean;
  twoFactorEnabled: boolean;
  preferredLanguage: string;
  createdAt: Date;
  userRoles: { role: { name: string; permissions: string[] } }[];
  sellerProfile: {
    id: string;
    approvalStatus: 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED';
    businessName: string;
    subscriptionPlan: 'FREE' | 'PRO';
    store: {
      id: string;
      name: string;
      username: string;
      status: 'ACTIVE' | 'PENDING' | 'SUSPENDED' | 'BANNED';
      isVerified: boolean;
      logoUrl: string | null;
    } | null;
  } | null;
}): AuthUserDTO {
  const roles = user.userRoles.map((ur) => ur.role.name as RoleName);
  const rolePerms = user.userRoles.flatMap((ur) => ur.role.permissions as Permission[]);
  const permissions = Array.from(new Set([...resolvePermissionsForRoles(roles), ...rolePerms]));

  return {
    id: user.id,
    fullName: user.fullName,
    username: user.username,
    email: user.email,
    phone: user.phone,
    avatarUrl: user.avatarUrl,
    status: user.status,
    phoneVerified: user.phoneVerified,
    twoFactorEnabled: user.twoFactorEnabled,
    preferredLanguage: (user.preferredLanguage === 'ru' ? 'ru' : 'uz') as SupportedLocale,
    roles,
    permissions,
    sellerProfile: user.sellerProfile
      ? {
          id: user.sellerProfile.id,
          approvalStatus: user.sellerProfile.approvalStatus,
          businessName: user.sellerProfile.businessName,
          subscriptionPlan: user.sellerProfile.subscriptionPlan,
          store: user.sellerProfile.store,
        }
      : null,
    createdAt: user.createdAt.toISOString(),
  };
}

const USER_WITH_CONTEXT_INCLUDE = {
  userRoles: { include: { role: true } },
  sellerProfile: {
    include: {
      store: {
        select: {
          id: true,
          name: true,
          username: true,
          status: true,
          isVerified: true,
          logoUrl: true,
        },
      },
    },
  },
} as const;

async function issueSessionTokens(
  userId: string,
  roles: RoleName[],
  permissions: Permission[],
  meta?: { userAgent?: string; ipAddress?: string },
) {
  const jti = crypto.randomUUID();
  const accessToken = signAccessToken({ sub: userId, roles, permissions });
  const refreshToken = signRefreshToken(userId, jti);

  await prisma.refreshToken.create({
    data: {
      userId,
      tokenHash: hashToken(refreshToken),
      userAgent: meta?.userAgent ?? null,
      ipAddress: meta?.ipAddress ?? null,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    },
  });

  return { accessToken, refreshToken };
}

export async function registerUser(
  input: {
    fullName: string;
    username: string;
    phone: string;
    email?: string;
    password: string;
    preferredLanguage?: SupportedLocale;
    accountType?: 'CUSTOMER' | 'SELLER';
    businessName?: string;
    storeName?: string;
    storeUsername?: string;
  },
  meta?: { userAgent?: string; ipAddress?: string },
) {
  const phone = normalizeUzPhone(input.phone);
  const username = input.username.trim().toLowerCase();
  const email = input.email?.trim().toLowerCase() || null;

  const existing = await prisma.user.findFirst({
    where: {
      OR: [
        { phone },
        { username },
        ...(email ? [{ email }] : []),
      ],
    },
  });

  if (existing) {
    if (existing.phone === phone) {
      throw new AppError(409, 'PHONE_EXISTS', 'Phone number is already registered');
    }
    if (existing.username === username) {
      throw new AppError(409, 'USERNAME_EXISTS', 'Username is already taken');
    }
    throw new AppError(409, 'EMAIL_EXISTS', 'Email address is already registered');
  }

  const wantsSeller = input.accountType === 'SELLER';
  const requestedStoreUsername = (input.storeUsername || username).trim().toLowerCase();
  if (wantsSeller) {
    const existingStore = await prisma.store.findUnique({
      where: { username: requestedStoreUsername },
    });
    if (existingStore) {
      throw new AppError(409, 'STORE_USERNAME_EXISTS', 'Store username is already taken');
    }
  }

  const customerRole = await prisma.role.findUnique({ where: { name: ROLES.CUSTOMER } });
  const sellerRole = wantsSeller
    ? await prisma.role.findUnique({ where: { name: ROLES.SELLER } })
    : null;

  if (!customerRole || (wantsSeller && !sellerRole)) {
    throw new AppError(500, 'ROLES_NOT_SEEDED', 'System roles have not been initialized');
  }

  const passwordHash = await hashPassword(input.password);

  const createdUser = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        fullName: input.fullName.trim(),
        username,
        phone,
        email,
        passwordHash,
        preferredLanguage: input.preferredLanguage ?? 'uz',
        lastActiveAt: new Date(),
        userRoles: {
          create: [
            { roleId: customerRole.id },
            ...(wantsSeller && sellerRole ? [{ roleId: sellerRole.id }] : []),
          ],
        },
      },
    });

    if (wantsSeller) {
      const sellerProfile = await tx.sellerProfile.create({
        data: {
          userId: user.id,
          businessName: (input.businessName || input.storeName || input.fullName).trim(),
          approvalStatus: 'PENDING',
        },
      });

      const store = await tx.store.create({
        data: {
          sellerProfileId: sellerProfile.id,
          name: (input.storeName || input.businessName || `${input.fullName}'s Store`).trim(),
          username: requestedStoreUsername,
          contactPhone: phone,
          contactEmail: email,
          status: 'PENDING',
        },
      });

      await tx.storeVerification.create({
        data: { storeId: store.id },
      });

      await tx.subscription.create({
        data: {
          sellerProfileId: sellerProfile.id,
          plan: 'FREE',
          status: 'ACTIVE',
          priceUzs: 0,
        },
      });
    }

    await tx.loginHistory.create({
      data: {
        userId: user.id,
        ipAddress: meta?.ipAddress ?? null,
        userAgent: meta?.userAgent ?? null,
        success: true,
        reason: 'REGISTER',
      },
    });

    return tx.user.findUniqueOrThrow({
      where: { id: user.id },
      include: USER_WITH_CONTEXT_INCLUDE,
    });
  });

  const dto = toAuthUserDTO(createdUser);
  const tokens = await issueSessionTokens(dto.id, dto.roles, dto.permissions, meta);

  return { user: dto, ...tokens };
}

export async function loginUser(
  input: { identifier: string; password: string; totpCode?: string },
  meta?: { userAgent?: string; ipAddress?: string },
) {
  const raw = input.identifier.trim();
  const normalizedPhone = normalizeUzPhone(raw);
  const lower = raw.toLowerCase();

  const user = await prisma.user.findFirst({
    where: {
      OR: [{ phone: normalizedPhone }, { email: lower }, { username: lower }],
    },
    include: USER_WITH_CONTEXT_INCLUDE,
  });

  if (!user) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid credentials');
  }

  const passwordValid = await verifyPassword(input.password, user.passwordHash);
  if (!passwordValid) {
    await prisma.loginHistory.create({
      data: {
        userId: user.id,
        ipAddress: meta?.ipAddress ?? null,
        userAgent: meta?.userAgent ?? null,
        success: false,
        reason: 'BAD_PASSWORD',
      },
    });
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid credentials');
  }

  if (user.status === 'BANNED') {
    throw new AppError(403, 'ACCOUNT_BANNED', 'This account has been permanently banned');
  }
  if (user.status === 'SUSPENDED') {
    throw new AppError(403, 'ACCOUNT_SUSPENDED', 'This account is currently suspended');
  }

  if (user.twoFactorEnabled && user.twoFactorSecret) {
    if (!input.totpCode) {
      return {
        requiresTwoFactor: true as const,
        user: null,
        accessToken: null,
        refreshToken: null,
      };
    }
    const totpOk = verifyTotpCode(user.twoFactorSecret, input.totpCode);
    if (!totpOk) {
      await prisma.loginHistory.create({
        data: {
          userId: user.id,
          ipAddress: meta?.ipAddress ?? null,
          userAgent: meta?.userAgent ?? null,
          success: false,
          reason: 'BAD_2FA_CODE',
        },
      });
      throw new AppError(401, 'INVALID_2FA_CODE', 'Invalid two-factor authentication code');
    }
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { lastActiveAt: new Date() },
  });

  await prisma.loginHistory.create({
    data: {
      userId: user.id,
      ipAddress: meta?.ipAddress ?? null,
      userAgent: meta?.userAgent ?? null,
      success: true,
      reason: 'PASSWORD_LOGIN',
    },
  });

  const dto = toAuthUserDTO(user);
  const tokens = await issueSessionTokens(dto.id, dto.roles, dto.permissions, meta);

  return {
    requiresTwoFactor: false as const,
    user: dto,
    ...tokens,
  };
}

export async function refreshSession(
  refreshToken: string,
  meta?: { userAgent?: string; ipAddress?: string },
) {
  let payload;
  try {
    payload = verifyRefreshToken(refreshToken);
  } catch {
    throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Invalid or expired refresh token');
  }

  const tokenHash = hashToken(refreshToken);
  const stored = await prisma.refreshToken.findUnique({
    where: { tokenHash },
  });

  if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
    throw new AppError(401, 'REFRESH_TOKEN_REVOKED', 'Refresh token is no longer valid');
  }

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    include: USER_WITH_CONTEXT_INCLUDE,
  });

  if (!user || user.status !== 'ACTIVE') {
    throw new AppError(403, 'ACCOUNT_UNAVAILABLE', 'Account is not active');
  }

  // Rotate refresh token
  await prisma.refreshToken.update({
    where: { id: stored.id },
    data: { revokedAt: new Date() },
  });

  const dto = toAuthUserDTO(user);
  const tokens = await issueSessionTokens(dto.id, dto.roles, dto.permissions, meta);

  return { user: dto, ...tokens };
}

export async function logoutSession(refreshToken?: string) {
  if (!refreshToken) return;
  const tokenHash = hashToken(refreshToken);
  await prisma.refreshToken.updateMany({
    where: { tokenHash, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function getAuthMe(userId: string): Promise<AuthUserDTO> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: USER_WITH_CONTEXT_INCLUDE,
  });
  if (!user) {
    throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
  }
  return toAuthUserDTO(user);
}

export async function sendPhoneOtp(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new AppError(404, 'USER_NOT_FOUND', 'User not found');

  const code = crypto.randomInt(100000, 999999).toString();
  const codeHash = hashToken(code);

  await prisma.phoneVerificationCode.create({
    data: {
      phone: user.phone,
      codeHash,
      purpose: 'VERIFY_PHONE',
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    },
  });

  // In production this dispatches via Uzbekistan SMS provider (PlayMobile / Eskiz).
  return {
    phone: user.phone,
    expiresInSeconds: 600,
    ...(process.env.NODE_ENV !== 'production' ? { devOtpCode: code } : {}),
  };
}

export async function verifyPhoneOtp(userId: string, code: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { sellerProfile: { include: { store: true } } },
  });
  if (!user) throw new AppError(404, 'USER_NOT_FOUND', 'User not found');

  const record = await prisma.phoneVerificationCode.findFirst({
    where: {
      phone: user.phone,
      purpose: 'VERIFY_PHONE',
      usedAt: null,
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: 'desc' },
  });

  if (!record) {
    throw new AppError(400, 'OTP_EXPIRED', 'Verification code expired or not requested');
  }

  if (record.attempts >= 5) {
    throw new AppError(429, 'OTP_TOO_MANY_ATTEMPTS', 'Too many invalid attempts');
  }

  if (record.codeHash !== hashToken(code.trim())) {
    await prisma.phoneVerificationCode.update({
      where: { id: record.id },
      data: { attempts: { increment: 1 } },
    });
    throw new AppError(400, 'OTP_INVALID', 'Invalid verification code');
  }

  await prisma.$transaction(async (tx) => {
    await tx.phoneVerificationCode.update({
      where: { id: record.id },
      data: { usedAt: new Date() },
    });
    await tx.user.update({
      where: { id: user.id },
      data: { phoneVerified: true },
    });
    if (user.sellerProfile?.store) {
      await tx.storeVerification.upsert({
        where: { storeId: user.sellerProfile.store.id },
        update: { phoneStatus: 'APPROVED' },
        create: {
          storeId: user.sellerProfile.store.id,
          phoneStatus: 'APPROVED',
        },
      });
    }
  });

  return { phoneVerified: true };
}

export async function setupTwoFactor(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new AppError(404, 'USER_NOT_FOUND', 'User not found');

  const secret = generateTotpSecret();
  await prisma.user.update({
    where: { id: userId },
    data: { twoFactorSecret: secret },
  });

  return {
    secret,
    otpauthUri: buildOtpAuthUri(user.username, secret),
  };
}

export async function enableTwoFactor(userId: string, code: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || !user.twoFactorSecret) {
    throw new AppError(400, '2FA_NOT_INITIALIZED', 'Run 2FA setup before enabling');
  }

  if (!verifyTotpCode(user.twoFactorSecret, code)) {
    throw new AppError(400, 'INVALID_2FA_CODE', 'Invalid authenticator code');
  }

  await prisma.user.update({
    where: { id: userId },
    data: { twoFactorEnabled: true },
  });

  return { twoFactorEnabled: true };
}

export async function disableTwoFactor(userId: string, password: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new AppError(404, 'USER_NOT_FOUND', 'User not found');

  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) {
    throw new AppError(401, 'INVALID_PASSWORD', 'Current password is incorrect');
  }

  await prisma.user.update({
    where: { id: userId },
    data: { twoFactorEnabled: false, twoFactorSecret: null },
  });

  return { twoFactorEnabled: false };
}
