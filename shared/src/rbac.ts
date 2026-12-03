export const ROLES = {
  CUSTOMER: 'CUSTOMER',
  SELLER: 'SELLER',
  MODERATOR: 'MODERATOR',
  ADMIN: 'ADMIN',
} as const;

export type RoleName = (typeof ROLES)[keyof typeof ROLES];

export const PERMISSIONS = {
  CATALOG_READ: 'catalog:read',
  FEED_INTERACT: 'feed:interact',
  ORDER_CREATE: 'order:create',
  CHAT_SEND: 'chat:send',
  PROFILE_MANAGE: 'profile:manage',
  SELLER_APPLY: 'seller:apply',
  SELLER_MANAGE_STORE: 'seller:manage_store',
  SELLER_MANAGE_PRODUCTS: 'seller:manage_products',
  SELLER_MANAGE_CONTENT: 'seller:manage_content',
  SELLER_MANAGE_ORDERS: 'seller:manage_orders',
  SELLER_MANAGE_MESSAGES: 'seller:manage_messages',
  ADMIN_OVERVIEW: 'admin:overview',
  ADMIN_USERS: 'admin:users',
  ADMIN_SELLERS: 'admin:sellers',
  ADMIN_MODERATION: 'admin:moderation',
  ADMIN_ORDERS: 'admin:orders',
  ADMIN_REPORTS: 'admin:reports',
  ADMIN_SETTINGS: 'admin:settings',
  ADMIN_LOGS: 'admin:logs',
} as const;

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const ROLE_PERMISSIONS: Record<RoleName, Permission[]> = {
  [ROLES.CUSTOMER]: [
    PERMISSIONS.CATALOG_READ,
    PERMISSIONS.FEED_INTERACT,
    PERMISSIONS.ORDER_CREATE,
    PERMISSIONS.CHAT_SEND,
    PERMISSIONS.PROFILE_MANAGE,
    PERMISSIONS.SELLER_APPLY,
  ],
  [ROLES.SELLER]: [
    PERMISSIONS.CATALOG_READ,
    PERMISSIONS.FEED_INTERACT,
    PERMISSIONS.ORDER_CREATE,
    PERMISSIONS.CHAT_SEND,
    PERMISSIONS.PROFILE_MANAGE,
    PERMISSIONS.SELLER_MANAGE_STORE,
    PERMISSIONS.SELLER_MANAGE_PRODUCTS,
    PERMISSIONS.SELLER_MANAGE_CONTENT,
    PERMISSIONS.SELLER_MANAGE_ORDERS,
    PERMISSIONS.SELLER_MANAGE_MESSAGES,
  ],
  [ROLES.MODERATOR]: [
    PERMISSIONS.CATALOG_READ,
    PERMISSIONS.PROFILE_MANAGE,
    PERMISSIONS.ADMIN_OVERVIEW,
    PERMISSIONS.ADMIN_MODERATION,
    PERMISSIONS.ADMIN_REPORTS,
    PERMISSIONS.ADMIN_LOGS,
  ],
  [ROLES.ADMIN]: Object.values(PERMISSIONS),
};

export function resolvePermissionsForRoles(roles: RoleName[]): Permission[] {
  const set = new Set<Permission>();
  for (const role of roles) {
    const perms = ROLE_PERMISSIONS[role];
    if (perms) {
      for (const perm of perms) set.add(perm);
    }
  }
  return Array.from(set);
}

export function hasRole(userRoles: string[], required: RoleName[]): boolean {
  return required.some((r) => userRoles.includes(r));
}

export function hasPermission(userPermissions: string[], required: Permission[]): boolean {
  return required.every((p) => userPermissions.includes(p));
}
