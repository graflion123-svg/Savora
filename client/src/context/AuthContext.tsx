import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { AuthUserDTO, Permission, RoleName, SupportedLocale } from '@savat/shared';
import { api, tokenStorage } from '../lib/api';
import { useI18n } from '../i18n/I18nContext';

interface AuthContextValue {
  user: AuthUserDTO | null;
  loading: boolean;
  isAuthenticated: boolean;
  hasRole: (...roles: RoleName[]) => boolean;
  hasPermission: (...perms: Permission[]) => boolean;
  login: (payload: {
    identifier: string;
    password: string;
    totpCode?: string;
  }) => Promise<{ requiresTwoFactor: boolean }>;
  register: (payload: {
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
  }) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUserDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const { setLocale } = useI18n();
  const lastSyncedTokenRef = useRef<string | null>(tokenStorage.getAccess());

  const refreshUser = useCallback(async () => {
    const token = tokenStorage.getAccess();
    lastSyncedTokenRef.current = token;
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const res = await api.get<{ success: true; data: AuthUserDTO }>('/auth/me');
      lastSyncedTokenRef.current = tokenStorage.getAccess();
      setUser(res.data.data);
      const storedLoc = localStorage.getItem('savat_locale');
      if (!storedLoc && res.data.data.preferredLanguage) {
        setLocale(res.data.data.preferredLanguage);
      }
    } catch {
      tokenStorage.clear();
      lastSyncedTokenRef.current = null;
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [setLocale]);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  // Keep open browser tabs in sync when localStorage auth tokens change in another tab
  useEffect(() => {
    const syncIfTokenChanged = () => {
      const currentToken = tokenStorage.getAccess();
      if (currentToken === lastSyncedTokenRef.current) return;
      lastSyncedTokenRef.current = currentToken;
      if (!currentToken) {
        setUser(null);
        setLoading(false);
        return;
      }
      void refreshUser();
    };

    const handleStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === 'savat_access_token' || e.key === 'savat_refresh_token') {
        syncIfTokenChanged();
      }
    };

    window.addEventListener('storage', handleStorage);
    window.addEventListener('focus', syncIfTokenChanged);
    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('focus', syncIfTokenChanged);
    };
  }, [refreshUser]);

  const login = async (payload: { identifier: string; password: string; totpCode?: string }) => {
    const res = await api.post('/auth/login', payload);
    const data = res.data.data;
    if (data.requiresTwoFactor) {
      return { requiresTwoFactor: true };
    }
    tokenStorage.setTokens(data.accessToken, data.refreshToken);
    lastSyncedTokenRef.current = data.accessToken;
    setUser(data.user);
    if (!localStorage.getItem('savat_locale') && data.user?.preferredLanguage) {
      setLocale(data.user.preferredLanguage);
    }
    return { requiresTwoFactor: false };
  };

  const register = async (payload: {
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
  }) => {
    const res = await api.post('/auth/register', payload);
    const data = res.data.data;
    tokenStorage.setTokens(data.accessToken, data.refreshToken);
    lastSyncedTokenRef.current = data.accessToken;
    setUser(data.user);
    if (data.user?.preferredLanguage) {
      setLocale(data.user.preferredLanguage);
    }
  };

  const logout = async () => {
    const refreshToken = tokenStorage.getRefresh();
    try {
      await api.post('/auth/logout', { refreshToken });
    } catch {
      // ignore network failure during logout
    } finally {
      tokenStorage.clear();
      lastSyncedTokenRef.current = null;
      setUser(null);
    }
  };

  const hasRoleFn = (...roles: RoleName[]) =>
    Boolean(user && roles.some((r) => user.roles.includes(r)));

  const hasPermissionFn = (...perms: Permission[]) =>
    Boolean(user && perms.every((p) => user.permissions.includes(p)));

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthenticated: Boolean(user),
        hasRole: hasRoleFn,
        hasPermission: hasPermissionFn,
        login,
        register,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
