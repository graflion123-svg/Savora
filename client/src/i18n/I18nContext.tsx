import React, { createContext, useContext, useEffect, useState } from 'react';
import type { SupportedLocale } from '@savat/shared';
import { TRANSLATIONS } from './translations';

interface I18nContextValue {
  locale: SupportedLocale;
  setLocale: (locale: SupportedLocale) => void;
  t: (key: string) => string;
  tr: (uz: string, ru: string) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<SupportedLocale>(() => {
    const saved = localStorage.getItem('savat_locale');
    return saved === 'ru' ? 'ru' : 'uz';
  });

  const setLocale = (next: SupportedLocale) => {
    const safe: SupportedLocale = next === 'ru' ? 'ru' : 'uz';
    setLocaleState(safe);
    localStorage.setItem('savat_locale', safe);
  };

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const t = (key: string) => TRANSLATIONS[locale][key] ?? TRANSLATIONS.uz[key] ?? key;
  const tr = (uz: string, ru: string) => (locale === 'ru' ? ru : uz);

  return (
    <I18nContext.Provider value={{ locale, setLocale, t, tr }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used within I18nProvider');
  return ctx;
}
