import { NavLink, Outlet, Link, useLocation } from 'react-router-dom';
import {
  Home,
  Store,
  Compass,
  MessageCircle,
  User,
  LogIn,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../i18n/I18nContext';
import { ThemeToggle, BrandLogo } from '../ui/Primitives';

export function CustomerShell() {
  const { isAuthenticated } = useAuth();
  const { t } = useI18n();
  const location = useLocation();
  const isFeedPage = location.pathname === '/';

  const navItems = [
    { to: '/', label: t('nav.feed'), icon: Home, end: true },
    { to: '/stores', label: t('nav.stores'), icon: Store, end: false },
    { to: '/explore', label: t('nav.explore'), icon: Compass, end: false },
    { to: '/chats', label: t('nav.chats'), icon: MessageCircle, end: false },
    { to: '/profile', label: t('nav.profile'), icon: User, end: false },
  ];

  return (
    <div className="min-h-dvh-safe flex flex-col bg-theme-canvas text-theme-primary transition-colors duration-200">
      {/* iPhone-style translucent floating pill on desktop: top on Lenta (/), bottom on other catalog pages */}
      <header
        className={`z-30 sticky top-0 border-b border-theme bg-theme-glass backdrop-blur-xl transition-all duration-300 md:fixed md:left-1/2 md:-translate-x-1/2 md:w-auto md:rounded-full md:border md:shadow-2xl ${
          isFeedPage ? 'md:top-3 md:bottom-auto' : 'md:top-auto md:bottom-4'
        }`}
      >
        <div className="mx-auto flex items-center justify-between gap-2 px-3 py-2 md:px-3 md:py-1.5">
          <div className="flex items-center gap-2.5 md:gap-3">
            <Link to="/" className="flex items-center gap-2 shrink-0" aria-label={t('brand')}>
              <BrandLogo size="sm" shape="circle" />
              <span className="font-semibold tracking-tight text-sm text-theme-primary md:hidden">
                {t('brand')}
              </span>
            </Link>

            {/* Desktop 5-section Nav */}
            <nav aria-label="Customer primary navigation" className="hidden md:flex items-center gap-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    title={item.label}
                    className={({ isActive }) =>
                      `inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-all ${
                        isActive
                          ? 'btn-theme-primary shadow-xs'
                          : 'text-theme-muted hover:bg-theme-muted hover:text-theme-primary'
                      }`
                    }
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="hidden lg:inline">{item.label}</span>
                  </NavLink>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-1.5">
            <ThemeToggle />
            {!isAuthenticated && (
              <Link
                to="/login"
                className="inline-flex items-center gap-1.5 rounded-full btn-theme-primary px-3 py-1.5 text-xs font-semibold"
              >
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('auth.signIn')}</span>
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main
        className={`mx-auto w-full max-w-7xl flex-1 px-3 sm:px-4 ${
          isFeedPage ? 'pt-3 md:pt-16 pb-20 md:pb-6' : 'pt-5 pb-24 md:pb-24'
        }`}
      >
        <Outlet />
      </main>

      {/* Mobile Bottom 5-section Nav */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 inset-x-0 z-30 border-t border-theme bg-theme-glass backdrop-blur-xl md:hidden"
      >
        <ul className="grid grid-cols-5">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `flex min-h-[56px] flex-col items-center justify-center gap-1 px-1 text-[11px] font-medium transition-colors ${
                      isActive ? 'text-theme-accent font-semibold' : 'text-theme-muted'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <span
                        className={`flex h-7 w-11 items-center justify-center rounded-full transition-colors ${
                          isActive ? 'btn-theme-primary' : ''
                        }`}
                      >
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span className="truncate max-w-full">{item.label}</span>
                    </>
                  )}
                </NavLink>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
