import React from 'react';
import { AlertTriangle, CheckCircle2, Loader2, Moon, Sun } from 'lucide-react';
import { SUPPORTED_LOCALES, type SupportedLocale } from '@savat/shared';
import { api, tokenStorage } from '../../lib/api';
import { useI18n } from '../../i18n/I18nContext';
import { useTheme } from '../../context/ThemeContext';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled,
  className = '',
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  const base =
    'inline-flex items-center justify-center gap-2 font-medium rounded-xl transition-all cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed';

  const variants = {
    primary: 'btn-theme-primary shadow-xs',
    secondary:
      'bg-theme-surface text-theme-primary border border-theme hover:brightness-95',
    ghost: 'bg-transparent text-theme-primary hover:bg-theme-muted',
    danger: 'bg-red-600 text-white hover:bg-red-700',
  };

  const sizes = {
    sm: 'px-3 py-1.5 text-xs min-h-9',
    md: 'px-4 py-2.5 text-sm min-h-11',
    lg: 'px-5 py-3 text-base min-h-12',
  };

  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`${base} ${variants[variant]} ${sizes[size]} ${className}`}
      {...rest}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}

export function Card({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-2xl border border-theme bg-theme-surface text-theme-primary shadow-xs ${className}`}
    >
      {children}
    </div>
  );
}

export function Badge({
  children,
  tone = 'neutral',
}: {
  children: React.ReactNode;
  tone?: 'neutral' | 'emerald' | 'amber' | 'red' | 'charcoal';
}) {
  const tones = {
    neutral: 'bg-theme-muted text-theme-primary border-theme',
    emerald: 'bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 border-emerald-600/25',
    amber: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/25',
    red: 'bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/25',
    charcoal: 'btn-theme-primary border-transparent',
  };

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

export function VerifiedBadge() {
  const { t } = useI18n();
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full bg-emerald-600/15 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-300 border border-emerald-600/25"
      title={t('common.verified')}
    >
      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{t('common.verified')}</span>
    </span>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-theme-muted">
      <Loader2 className="h-6 w-6 animate-spin text-theme-accent mb-2" aria-hidden="true" />
      {label && <p className="text-sm">{label}</p>}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-theme bg-theme-surface px-6 py-12 text-center">
      {icon && (
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-theme-muted text-theme-accent">
          {icon}
        </div>
      )}
      <h3 className="text-base font-semibold text-theme-primary">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-theme-muted">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorBanner({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { t } = useI18n();
  return (
    <div
      role="alert"
      className="flex items-center justify-between gap-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300"
    >
      <div className="flex items-center gap-2">
        <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{message}</span>
      </div>
      {onRetry && (
        <Button size="sm" variant="secondary" onClick={onRetry}>
          {t('common.retry')}
        </Button>
      )}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon,
  onClick,
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon?: React.ReactNode;
  onClick?: () => void;
}) {
  const inner = (
    <Card className={`p-4 sm:p-5 h-full ${onClick ? 'hover:border-current transition-colors' : ''}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="text-left">
          <p className="text-xs font-medium uppercase tracking-wide text-theme-muted">{label}</p>
          <p className="mt-1.5 text-xl sm:text-2xl font-bold text-theme-primary tabular-nums">
            {value}
          </p>
          {hint && <p className="mt-1 text-xs text-theme-muted">{hint}</p>}
        </div>
        {icon && (
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-theme-muted text-theme-accent shrink-0">
            {icon}
          </div>
        )}
      </div>
    </Card>
  );

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className="w-full text-left cursor-pointer">
        {inner}
      </button>
    );
  }
  return inner;
}

export function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const { locale, setLocale, tr } = useI18n();
  const labels: Record<SupportedLocale, string> = {
    uz: 'UZ',
    ru: 'RU',
  };

  return (
    <div
      className="inline-flex items-center rounded-xl border border-theme bg-theme-muted p-0.5"
      role="group"
      aria-label={tr('Tilni tanlash', 'Выбор языка')}
    >
      {SUPPORTED_LOCALES.map((loc) => (
        <button
          key={loc}
          type="button"
          onClick={() => {
            setLocale(loc);
            if (tokenStorage.getAccess()) {
              void api.patch('/users/me', { preferredLanguage: loc }).catch(() => {});
            }
          }}
          aria-pressed={locale === loc}
          className={`rounded-lg px-2 py-1 text-xs font-semibold transition-colors cursor-pointer ${
            locale === loc
              ? 'btn-theme-primary'
              : 'text-theme-muted hover:text-theme-primary'
          } ${compact ? 'px-1.5' : ''}`}
        >
          {labels[loc]}
        </button>
      ))}
    </div>
  );
}

export function BrandLogo({
  size = 'md',
  shape = 'circle',
}: {
  size?: 'sm' | 'md' | 'lg';
  shape?: 'circle' | 'rounded';
}) {
  const dims = size === 'sm' ? 'h-8 w-8' : size === 'lg' ? 'h-10 w-10' : 'h-9 w-9';
  const radius = shape === 'circle' ? 'rounded-full' : 'rounded-xl';
  return (
    <img
      src="/savora-logo.jpg"
      alt="Savora"
      className={`${dims} ${radius} object-cover border border-theme bg-[#faf7f0] shrink-0`}
    />
  );
}

export function ThemeToggle() {
  const { resolved, toggle } = useTheme();
  const { tr } = useI18n();
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={resolved === 'dark' ? tr("Yorug' rejimga o'tish", 'Светлая тема') : tr("Tungi rejimga o'tish", 'Тёмная тема')}
      title={resolved === 'dark' ? tr("Yorug' rejim", 'Светлая тема') : tr('Tungi rejim', 'Тёмная тема')}
      className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-theme bg-theme-muted text-theme-accent hover:brightness-95 transition-all cursor-pointer"
    >
      {resolved === 'dark' ? (
        <Sun className="h-4 w-4" aria-hidden="true" />
      ) : (
        <Moon className="h-4 w-4" aria-hidden="true" />
      )}
    </button>
  );
}
