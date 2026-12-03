import { useRef } from 'react';
import { NavLink, Outlet, Link } from 'react-router-dom';
import {
  BarChart3,
  Users,
  Store,
  ShieldAlert,
  Receipt,
  Flag,
  Settings,
  ScrollText,
  ArrowLeft,
  Menu,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../i18n/I18nContext';
import { LanguageSwitcher, Badge, ThemeToggle, BrandLogo } from '../ui/Primitives';

export function AdminShell() {
  const { user } = useAuth();
  const { t, tr } = useI18n();
  const drawerRef = useRef<HTMLDialogElement>(null);

  const navItems = [
    { to: '/admin', label: t('admin.nav.overview'), icon: BarChart3, end: true },
    { to: '/admin/users', label: t('admin.nav.users'), icon: Users, end: false },
    { to: '/admin/sellers', label: t('admin.nav.sellers'), icon: Store, end: false },
    { to: '/admin/moderation', label: t('admin.nav.moderation'), icon: ShieldAlert, end: false },
    { to: '/admin/orders', label: t('admin.nav.orders'), icon: Receipt, end: false },
    { to: '/admin/reports', label: t('admin.nav.reports'), icon: Flag, end: false },
    { to: '/admin/settings', label: t('admin.nav.settings'), icon: Settings, end: false },
    { to: '/admin/logs', label: t('admin.nav.logs'), icon: ScrollText, end: false },
  ];

  const closeDrawer = () => drawerRef.current?.close();

  const renderNav = (onClick?: () => void) => (
    <div className="flex flex-col h-full justify-between">
      <div>
        <div className="px-3 py-2 mb-4">
          <div className="flex items-center gap-2.5">
            <BrandLogo size="sm" shape="rounded" />
            <span className="font-semibold text-theme-primary">{t('brand')} · {t('common.adminPanel')}</span>
          </div>
          <div className="mt-2 flex items-center gap-1.5">
            <Badge tone="charcoal">{user?.roles.join(' · ')}</Badge>
          </div>
        </div>

        <nav aria-label={tr('Admin navigatsiyasi', 'Навигация админа')} className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={onClick}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'btn-theme-primary'
                      : 'text-theme-muted hover:bg-theme-muted hover:text-theme-primary'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-theme pt-4 mt-4">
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
        {renderNav()}
      </aside>

      <dialog
        ref={drawerRef}
        aria-label="Admin navigation drawer"
        onClick={(e) => {
          if (e.target === drawerRef.current) closeDrawer();
        }}
        className="m-0 h-dvh max-h-none w-72 max-w-[85dvw] border-r border-theme bg-theme-surface text-theme-primary p-4 backdrop:bg-black/55"
      >
        <div className="flex justify-end mb-2">
          <button
            type="button"
            onClick={closeDrawer}
            aria-label="Close admin menu"
            className="rounded-lg p-2 text-theme-muted hover:bg-theme-muted"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        {renderNav(closeDrawer)}
      </dialog>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-theme bg-theme-surface/95 backdrop-blur px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => drawerRef.current?.showModal()}
              aria-label="Open admin menu"
              className="lg:hidden rounded-xl border border-theme p-2 text-theme-primary hover:bg-theme-muted"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="font-semibold text-theme-primary">{t('common.adminPanel')}</span>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <LanguageSwitcher compact />
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto space-y-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
