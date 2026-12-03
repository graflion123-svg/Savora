import type { SupportedLocale } from '@savat/shared';

export function formatUZS(amount: number | string, locale: SupportedLocale = 'uz'): string {
  const num = typeof amount === 'string' ? Number(amount) : amount;
  if (!Number.isFinite(num)) return locale === 'ru' ? '0 сум' : "0 so'm";
  const formatted = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 }).format(Math.round(num));
  const suffix = locale === 'ru' ? 'сум' : "so'm";
  return `${formatted} ${suffix}`;
}

export function formatCompactNumber(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

export function formatDateTime(iso: string, locale: SupportedLocale): string {
  const loc = locale === 'ru' ? 'ru-RU' : 'uz-UZ';
  return new Intl.DateTimeFormat(loc, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
}
