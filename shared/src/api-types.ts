import { Permission, RoleName } from './rbac';
import { SupportedLocale } from './uzbekistan';

export type AccountStatus = 'ACTIVE' | 'SUSPENDED' | 'BANNED';
export type SellerApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED';
export type StoreStatus = 'ACTIVE' | 'PENDING' | 'SUSPENDED' | 'BANNED';

export interface AuthUserDTO {
  id: string;
  fullName: string;
  username: string;
  email: string | null;
  phone: string;
  avatarUrl: string | null;
  status: AccountStatus;
  phoneVerified: boolean;
  twoFactorEnabled: boolean;
  preferredLanguage: SupportedLocale;
  roles: RoleName[];
  permissions: Permission[];
  sellerProfile: {
    id: string;
    approvalStatus: SellerApprovalStatus;
    businessName: string;
    subscriptionPlan: 'FREE' | 'PRO';
    store: {
      id: string;
      name: string;
      username: string;
      status: StoreStatus;
      isVerified: boolean;
      logoUrl: string | null;
    } | null;
  } | null;
  createdAt: string;
}

export interface ApiSuccess<T> {
  success: true;
  data: T;
  message?: string;
}

export interface ApiError {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}
