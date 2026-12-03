import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useI18n } from '../../i18n/I18nContext';
import { getApiErrorMessage } from '../../lib/api';
import { Button, Card, ErrorBanner, LanguageSwitcher, BrandLogo } from '../../components/ui/Primitives';

export function RegisterPage() {
  const { register } = useAuth();
  const { showToast } = useToast();
  const { t, tr, locale } = useI18n();
  const navigate = useNavigate();

  const [accountType, setAccountType] = useState<'CUSTOMER' | 'SELLER'>('CUSTOMER');
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [phone, setPhone] = useState('+998');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [businessName, setBusinessName] = useState('');
  const [storeName, setStoreName] = useState('');
  const [storeUsername, setStoreUsername] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await register({
        fullName,
        username,
        phone,
        email: email.trim() || undefined,
        password,
        preferredLanguage: locale,
        accountType,
        ...(accountType === 'SELLER'
          ? {
              businessName,
              storeName,
              storeUsername: storeUsername || username,
            }
          : {}),
      });
      showToast(tr('Akkaunt muvaffaqiyatli yaratildi', 'Аккаунт успешно создан'), 'success');
      navigate(accountType === 'SELLER' ? '/seller' : '/', { replace: true });
    } catch (err) {
      setError(getApiErrorMessage(err, tr('Ro‘yxatdan o‘tish amalga oshmadi', 'Ошибка регистрации')));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh-safe flex flex-col justify-center bg-theme-canvas text-theme-primary px-4 py-10">
      <div className="mx-auto w-full max-w-lg space-y-5">
        <div className="flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5">
            <BrandLogo size="md" shape="rounded" />
            <span className="font-semibold text-lg text-theme-primary">{t('brand')}</span>
          </Link>
          <LanguageSwitcher compact />
        </div>

        <Card className="p-6 sm:p-7">
          <h1 className="text-xl font-bold text-charcoal-950">{t('auth.signUp')}</h1>
          <p className="mt-1 text-sm text-neutral-500">{t('tagline')}</p>

          <fieldset className="mt-4">
            <legend className="text-xs font-semibold uppercase tracking-wide text-neutral-500 mb-2">
              {tr('Akkaunt turi', 'Тип аккаунта')}
            </legend>
            <div className="grid grid-cols-2 gap-2">
              <label
                className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-medium cursor-pointer ${
                  accountType === 'CUSTOMER'
                    ? 'border-transparent btn-theme-primary'
                    : 'border-theme bg-theme-surface text-theme-primary'
                }`}
              >
                <input
                  type="radio"
                  name="accountType"
                  value="CUSTOMER"
                  checked={accountType === 'CUSTOMER'}
                  onChange={() => setAccountType('CUSTOMER')}
                  className="visually-hidden"
                />
                <span>{t('common.customerPanel')}</span>
              </label>

              <label
                className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-medium cursor-pointer ${
                  accountType === 'SELLER'
                    ? 'border-transparent btn-theme-primary'
                    : 'border-theme bg-theme-surface text-theme-primary'
                }`}
              >
                <input
                  type="radio"
                  name="accountType"
                  value="SELLER"
                  checked={accountType === 'SELLER'}
                  onChange={() => setAccountType('SELLER')}
                  className="visually-hidden"
                />
                <span>{t('common.sellerPanel')}</span>
              </label>
            </div>
          </fieldset>

          {error && (
            <div className="mt-4">
              <ErrorBanner message={error} />
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label htmlFor="reg-fullname" className="block text-sm font-medium text-charcoal-900 mb-1">
                {t('auth.fullName')}
              </label>
              <input
                id="reg-fullname"
                name="fullName"
                type="text"
                autoComplete="name"
                required
                minLength={2}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="field-input w-full min-h-12 rounded-xl border border-theme bg-theme-surface px-3.5 text-theme-primary"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="reg-username" className="block text-sm font-medium text-charcoal-900 mb-1">
                  {t('auth.username')}
                </label>
                <span id="reg-user-hint" className="block text-xs text-neutral-500 mb-1">
                  {tr('3-32 harf, raqam, . yoki _', '3-32 буквы, цифры, . или _')}
                </span>
                <input
                  id="reg-username"
                  name="username"
                  type="text"
                  autoComplete="username"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  pattern="[a-zA-Z0-9._]{3,32}"
                  required
                  aria-describedby="reg-user-hint"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="field-input w-full min-h-12 rounded-xl border border-theme bg-theme-surface px-3.5 text-theme-primary"
                />
              </div>

              <div>
                <label htmlFor="reg-phone" className="block text-sm font-medium text-charcoal-900 mb-1">
                  {t('auth.phone')}
                </label>
                <span id="reg-phone-hint" className="block text-xs text-neutral-500 mb-1">
                  Format: +998901234567
                </span>
                <input
                  id="reg-phone"
                  name="phone"
                  type="tel"
                  autoComplete="tel"
                  inputMode="tel"
                  required
                  pattern="\+?998\d{9}"
                  aria-describedby="reg-phone-hint"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="field-input w-full min-h-12 rounded-xl border border-theme bg-theme-surface px-3.5 text-theme-primary"
                />
              </div>
            </div>

            <div>
              <label htmlFor="reg-email" className="block text-sm font-medium text-charcoal-900 mb-1">
                {t('auth.email')}
              </label>
              <input
                id="reg-email"
                name="email"
                type="email"
                autoComplete="email"
                spellCheck={false}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="field-input w-full min-h-12 rounded-xl border border-theme bg-theme-surface px-3.5 text-theme-primary"
              />
            </div>

            <div>
              <label htmlFor="reg-password" className="block text-sm font-medium text-charcoal-900 mb-1">
                {t('auth.password')}
              </label>
              <span id="reg-pass-hint" className="block text-xs text-neutral-500 mb-1">
                {tr('Kamida 8 ta belgi', 'Минимум 8 символов')}
              </span>
              <div className="relative">
                <input
                  id="reg-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  minLength={8}
                  required
                  aria-describedby="reg-pass-hint"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="field-input w-full min-h-12 rounded-xl border border-theme bg-theme-surface pl-3.5 pr-12 text-theme-primary"
                />
                <button
                  type="button"
                  aria-pressed={showPassword}
                  aria-label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-2 text-theme-muted hover:bg-theme-muted cursor-pointer"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {accountType === 'SELLER' && (
              <div className="rounded-xl border border-theme bg-theme-muted/40 p-4 space-y-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-charcoal-800">
                  {tr("Do‘kon ma’lumotlari", 'Данные магазина')}
                </p>
                <div>
                  <label htmlFor="reg-business" className="block text-sm font-medium text-charcoal-900 mb-1">
                    {tr('Biznes / Yuridik nomi', 'Название бизнеса / юр. лица')}
                  </label>
                  <input
                    id="reg-business"
                    name="businessName"
                    type="text"
                    required
                    minLength={2}
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    className="field-input w-full min-h-11 rounded-xl border border-theme bg-theme-surface px-3.5 text-theme-primary"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="reg-store-name" className="block text-sm font-medium text-charcoal-900 mb-1">
                      {tr('Do‘kon nomi', 'Название магазина')}
                    </label>
                    <input
                      id="reg-store-name"
                      name="storeName"
                      type="text"
                      required
                      minLength={2}
                      value={storeName}
                      onChange={(e) => setStoreName(e.target.value)}
                      className="field-input w-full min-h-11 rounded-xl border border-theme bg-theme-surface px-3.5 text-theme-primary"
                    />
                  </div>
                  <div>
                    <label htmlFor="reg-store-handle" className="block text-sm font-medium text-charcoal-900 mb-1">
                      {tr('Do‘kon havolasi (@username)', 'Адрес магазина (@username)')}
                    </label>
                    <input
                      id="reg-store-handle"
                      name="storeUsername"
                      type="text"
                      autoCorrect="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      placeholder={username || 'my_store'}
                      value={storeUsername}
                      onChange={(e) => setStoreUsername(e.target.value)}
                      className="field-input w-full min-h-11 rounded-xl border border-theme bg-theme-surface px-3.5 text-theme-primary"
                    />
                  </div>
                </div>
              </div>
            )}

            <Button type="submit" loading={submitting} className="w-full" size="lg">
              {t('auth.signUp')}
            </Button>
          </form>

          <div className="mt-5 border-t border-theme pt-4 text-center text-sm text-theme-muted">
            <span>{tr('Akkauntingiz bormi? ', 'Уже есть аккаунт? ')}</span>
            <Link to="/login" className="font-semibold text-theme-primary underline underline-offset-4">
              {t('auth.signIn')}
            </Link>
          </div>
        </Card>
      </div>
    </div>
  );
}
