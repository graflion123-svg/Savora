import { useCallback, useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, Link, useLocation } from 'react-router-dom';
import { io } from 'socket.io-client';
import {
  LayoutDashboard,
  Package,
  Clapperboard,
  ClipboardList,
  MessageSquare,
  Settings,
  ArrowLeft,
  Menu,
  X,
  AlertCircle,
  ExternalLink,
} from 'lucide-react';
import { api, tokenStorage } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../i18n/I18nContext';
import { Badge, LanguageSwitcher, ThemeToggle, BrandLogo } from '../ui/Primitives';

export function SellerShell() {
  const { user, isAuthenticated } = useAuth();
  const { t, tr } = useI18n();
  const location = useLocation();
  const drawerRef = useRef<HTMLDialogElement>(null);
  const [unreadMessages, setUnreadMessages] = useState(0);

  const loadUnreadCount = useCallback(async () => {
    if (!isAuthenticated || !user?.sellerProfile?.store) {
      setUnreadMessages(0);
      return;
    }
    try {
      const res = await api.get('/chat/conversations', { params: { scope: 'seller' } });
      const list = res.data.data as { sellerUnread?: number }[];
      const total = list.reduce((sum, c) => sum + (c.sellerUnread ?? 0), 0);
      setUnreadMessages(total);
    } catch {
      // ignore if store pending or unavailable
    }
  }, [isAuthenticated, user?.sellerProfile?.store]);

  useEffect(() => {
    void loadUnreadCount();
  }, [loadUnreadCount, location.pathname]);

  useEffect(() => {
    const onUnreadUpdate = (ev: Event) => {
      const count = (ev as CustomEvent<number>).detail;
      if (typeof count === 'number') setUnreadMessages(count);
    };
    const onFocus = () => void loadUnreadCount();
    window.addEventListener('savat:seller-unread', onUnreadUpdate);
    window.addEventListener('focus', onFocus);
    return () => {
      window.removeEventListener('savat:seller-unread', onUnreadUpdate);
      window.removeEventListener('focus', onFocus);
    };
  }, [loadUnreadCount]);

  useEffect(() => {
    if (!isAuthenticated || !user?.sellerProfile?.store) return;
    const token = tokenStorage.getAccess();
    if (!token) return;

    const socket = io('/', {
      auth: { token },
      transports: ['websocket', 'polling'],
    });

    socket.on('chat:message', (payload: { message?: { senderId?: string } }) => {
      if (payload?.message?.senderId && payload.message.senderId !== user.id) {
        void loadUnreadCount();
      }
    });

    return () => {
      socket.disconnect();
    };
  }, [isAuthenticated, loadUnreadCount, user?.id, user?.sellerProfile?.store]);

  const navItems = [
    { to: '/seller', label: t('seller.nav.dashboard'), icon: LayoutDashboard, end: true },
    { to: '/seller/products', label: t('seller.nav.products'), icon: Package, end: false },
    { to: '/seller/studio', label: t('seller.nav.studio'), icon: Clapperboard, end: false },
    { to: '/seller/orders', label: t('seller.nav.orders'), icon: ClipboardList, end: false },
    { to: '/seller/messages', label: t('seller.nav.messages'), icon: MessageSquare, end: false },
  ];

  const store = user?.sellerProfile?.store;
  const approvalStatus = user?.sellerProfile?.approvalStatus ?? 'PENDING';
  const approvalLabel =
    approvalStatus === 'APPROVED'
      ? tr('Tasdiqlangan', 'Одобрен')
      : approvalStatus === 'REJECTED'
        ? tr('Rad etilgan', 'Отклонён')
        : approvalStatus === 'SUSPENDED'
          ? tr('To‘xtatilgan', 'Приостановлен')
          : tr('Kutilmoqda', 'На проверке');

  const closeDrawer = () => drawerRef.current?.close();

  const renderLinks = (onClick?: () => void) => (
    <div className="flex flex-col h-full justify-between">
      <div>
        <div className="px-3 py-2 mb-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-theme-muted">
            {t('common.sellerPanel')}
          </p>
          <p className="mt-1 font-semibold text-theme-primary truncate">
            {store?.name || user?.sellerProfile?.businessName}
          </p>
          <div className="mt-1.5 flex items-center gap-1.5">
            <Badge tone={approvalStatus === 'APPROVED' ? 'emerald' : approvalStatus === 'REJECTED' ? 'red' : 'amber'}>
              {approvalLabel}
            </Badge>
            <Badge tone="neutral">{user?.sellerProfile?.subscriptionPlan || 'FREE'}</Badge>
          </div>
        </div>

        <nav aria-label="Seller primary navigation" className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const showSmsAlert = item.to === '/seller/messages' && unreadMessages > 0;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={onClick}
                className={({ isActive }) =>
                  `flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'btn-theme-primary'
                      : 'text-theme-muted hover:bg-theme-muted hover:text-theme-primary'
                  }`
                }
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span className="relative shrink-0">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    {showSmsAlert && (
                      <span
                        aria-hidden="true"
                        className="absolute -top-1 -right-1 h-2 w-2 rounded-full bg-red-600 ring-2 ring-[var(--bg-surface)]"
                      />
                    )}
                  </span>
                  <span className="truncate">{item.label}</span>
                </span>

                {showSmsAlert && (
                  <span
                    aria-label={tr(`${unreadMessages} ta yangi xabar`, `${unreadMessages} новых сообщений`)}
                    className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1.5 text-[11px] font-bold text-white shadow-xs shrink-0"
                  >
                    {unreadMessages > 99 ? '99+' : unreadMessages}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="space-y-1 border-t border-theme pt-4 mt-4">
        <NavLink
          to="/seller/settings"
          onClick={onClick}
          className={({ isActive }) =>
            `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
              isActive
                ? 'btn-theme-primary'
                : 'text-theme-muted hover:bg-theme-muted hover:text-theme-primary'
            }`
          }
        >
          <Settings className="h-4 w-4" aria-hidden="true" />
          <span>{t('seller.settings')}</span>
        </NavLink>

        {store?.username && (
          <Link
            to={`/store/${store.username}`}
            onClick={onClick}
            className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-theme-muted hover:bg-theme-muted hover:text-theme-primary"
          >
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
            <span>{tr("Do‘kon sahifasi", 'Витрина магазина')}</span>
          </Link>
        )}

        <Link
          to="/"
          onClick={onClick}
          className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-theme-muted hover:bg-theme-muted hover:text-theme-primary"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{t('common.customerPanel')}</span>
        </Link>
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh-safe flex bg-theme-canvas text-theme-primary transition-colors duration-200">
      <aside className="hidden lg:flex w-64 shrink-0 flex-col border-r border-theme bg-theme-surface p-4">
        {renderLinks()}
      </aside>

      <dialog
        ref={drawerRef}
        aria-label={tr('Sotuvchi menyusi', 'Меню продавца')}
        onClick={(e) => {
          if (e.target === drawerRef.current) closeDrawer();
        }}
        className="m-0 h-dvh max-h-none w-72 max-w-[85dvw] border-r border-theme bg-theme-surface text-theme-primary p-4 backdrop:bg-black/55"
      >
        <div className="flex justify-end mb-2">
          <button
            type="button"
            onClick={closeDrawer}
            aria-label={tr('Menyuni yopish', 'Закрыть меню')}
            className="rounded-lg p-2 text-theme-muted hover:bg-theme-muted"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        {renderLinks(closeDrawer)}
      </dialog>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-theme bg-theme-surface/95 backdrop-blur px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => drawerRef.current?.showModal()}
              aria-label={tr('Sotuvchi menyusini ochish', 'Открыть меню продавца')}
              className="relative lg:hidden rounded-xl border border-theme p-2 text-theme-primary hover:bg-theme-muted"
            >
              <Menu className="h-5 w-5" />
              {unreadMessages > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-red-600 ring-2 ring-[var(--bg-surface)]"
                />
              )}
            </button>
            <BrandLogo size="sm" shape="rounded" />
            <span className="font-semibold text-theme-primary">{t('brand')} · {t('common.sellerPanel')}</span>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <LanguageSwitcher compact />
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto space-y-5">
          {approvalStatus !== 'APPROVED' && (
            <div
              role="status"
              className="flex items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-800 dark:text-amber-300"
            >
              <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="font-semibold">
                  {tr('Sotuvchi tasdiqlanishi', 'Проверка продавца')}: {approvalLabel}
                </p>
                <p className="text-xs mt-0.5 opacity-90">
                  {tr(
                    'Admin arizangizni tasdiqlashi bilan sotuvchi vositalari to‘liq ochiladi.',
                    'Инструменты продавца откроются сразу после одобрения заявки администратором.',
                  )}
                </p>
              </div>
            </div>
          )}
          <Outlet />
        </main>
      </div>
    </div>
  );
}
