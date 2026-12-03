import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useI18n } from '../../i18n/I18nContext';
import { getApiErrorMessage } from '../../lib/api';
import { Button, Card, ErrorBanner, LanguageSwitcher, BrandLogo } from '../../components/ui/Primitives';

export function LoginPage() {
  const { login } = useAuth();
  const { showToast } = useToast();
  const { t, tr } = useI18n();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from || '/';

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [requires2fa, setRequires2fa] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await login({
        identifier,
        password,
        ...(requires2fa ? { totpCode } : {}),
      });
      if (res.requiresTwoFactor) {
        setRequires2fa(true);
        showToast(tr('6 xonali 2FA kodini kiriting', 'Введите 6-значный код 2FA'), 'info');
        return;
      }
      showToast(tr('Muvaffaqiyatli kirdingiz', 'Вы успешно вошли'), 'success');
      navigate(from, { replace: true });
    } catch (err) {
      setError(getApiErrorMessage(err, tr('Kirish amalga oshmadi', 'Не удалось войти')));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh-safe flex flex-col justify-center bg-theme-canvas text-theme-primary px-4 py-10">
      <div className="mx-auto w-full max-w-md space-y-5">
        <div className="flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5">
            <BrandLogo size="md" shape="rounded" />
            <span className="font-semibold text-lg text-theme-primary">{t('brand')}</span>
          </Link>
          <LanguageSwitcher compact />
        </div>

        <Card className="p-6 sm:p-7">
          <h1 className="text-xl font-bold text-charcoal-950">{t('auth.signIn')}</h1>
          <p className="mt-1 text-sm text-neutral-500">{t('tagline')}</p>

          {error && (
            <div className="mt-4">
              <ErrorBanner message={error} />
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label htmlFor="login-identifier" className="block text-sm font-medium text-charcoal-900 mb-1">
                {t('auth.identifier')}
              </label>
              <span id="login-id-hint" className="block text-xs text-neutral-500 mb-1.5">
                {tr('Masalan: +998901234567, email yoki username', 'Например: +998901234567, email или username')}
              </span>
              <input
                id="login-identifier"
                name="username"
                type="text"
                autoComplete="username"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                enterKeyHint="next"
                required
                aria-describedby="login-id-hint"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                className="field-input w-full min-h-12 rounded-xl border border-theme bg-theme-surface px-3.5 text-theme-primary focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="login-password" className="block text-sm font-medium text-charcoal-900 mb-1">
                {t('auth.password')}
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  enterKeyHint={requires2fa ? 'next' : 'done'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="field-input w-full min-h-12 rounded-xl border border-theme bg-theme-surface pl-3.5 pr-12 text-theme-primary focus:outline-none"
                />
                <button
                  type="button"
                  aria-pressed={showPassword}
                  aria-label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-2 text-theme-muted hover:bg-theme-muted hover:text-theme-primary cursor-pointer"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {requires2fa && (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-theme-primary">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  <span>{tr('Ikki bosqichli tasdiqlash talab qilinadi', 'Требуется двухфакторная аутентификация')}</span>
                </div>
                <label htmlFor="login-totp" className="block text-xs font-medium text-theme-primary">
                  {tr('6 xonali authenticator kodi', '6-значный код из аутентификатора')}
                </label>
                <input
                  id="login-totp"
                  name="totpCode"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="\d{6}"
                  required
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                  className="w-full min-h-11 rounded-xl border border-theme bg-theme-surface px-3 text-theme-primary tracking-widest"
                />
              </div>
            )}

            <Button type="submit" loading={submitting} className="w-full" size="lg">
              {t('auth.signIn')}
            </Button>
          </form>

          <div className="mt-5 border-t border-theme pt-4 text-center text-sm text-theme-muted">
            <span>{tr(`${t('brand')}da yangimisiz? `, `Впервые в ${t('brand')}? `)}</span>
            <Link to="/register" className="font-semibold text-theme-primary underline underline-offset-4">
              {t('auth.signUp')}
            </Link>
          </div>
        </Card>

        {/* Seeded local dev quick-fill helpers */}
        <Card className="p-4 text-xs text-theme-muted space-y-2">
          <p className="font-semibold text-theme-primary">{tr('Test akkauntlar (Lokal):', 'Тестовые аккаунты (Локально):')}</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setIdentifier('aziz_buyer');
                setPassword('Customer1234!');
              }}
              className="rounded-lg border border-theme px-2.5 py-1 hover:bg-theme-muted cursor-pointer"
            >
              {tr('Xaridor', 'Покупатель')}: aziz_buyer
            </button>
            <button
              type="button"
              onClick={() => {
                setIdentifier('tashkent_style');
                setPassword('Seller1234!');
              }}
              className="rounded-lg border border-theme px-2.5 py-1 hover:bg-theme-muted cursor-pointer"
            >
              {tr('Sotuvchi', 'Продавец')}: tashkent_style
            </button>
            <button
              type="button"
              onClick={() => {
                setIdentifier('admin');
                setPassword('Admin1234!');
              }}
              className="rounded-lg border border-theme px-2.5 py-1 hover:bg-theme-muted cursor-pointer"
            >
              {tr('Admin', 'Админ')}: admin
            </button>
          </div>
        </Card>
      </div>
    </div>
  );
}
