import React from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { ROLES, type RoleName } from '@savat/shared';
import { Store, ShieldAlert, ArrowLeft, LogIn } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { BrandLogo, Button, Card, Spinner } from '../ui/Primitives';
import { useI18n } from '../../i18n/I18nContext';

export function ProtectedRoute({
  children,
  roles,
}: {
  children: React.ReactNode;
  roles?: RoleName[];
}) {
  const { user, isAuthenticated, loading, hasRole } = useAuth();
  const { t, tr } = useI18n();
  const location = useLocation();

  if (loading) {
    return <Spinner label={t('common.loading')} />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (roles && roles.length > 0 && !hasRole(...roles)) {
    const needsSeller = roles.includes(ROLES.SELLER);
    const title = needsSeller
      ? tr('Sotuvchi akkaunti kerak', 'Требуется аккаунт продавца')
      : tr('Ruxsat yetarli emas', 'Недостаточно прав');

    const subtitle = needsSeller
      ? tr(
          `Siz hozir @${user?.username} sifatida kirgansiz. Sotuvchi panelidan foydalanish uchun sotuvchi akkauntiga kiring yoki do‘kon oching.`,
          `Вы сейчас вошли как @${user?.username}. Войдите в аккаунт продавца или откройте магазин, чтобы пользоваться панелью продавца.`,
        )
      : tr(
          `Siz hozir @${user?.username} sifatida kirgansiz va bu bo‘limga kirish huquqiga ega emassiz.`,
          `Вы вошли как @${user?.username} и не имеете доступа к этому разделу.`,
        );

    return (
      <div className="min-h-dvh-safe flex flex-col justify-center bg-theme-canvas text-theme-primary px-4 py-10">
        <div className="mx-auto w-full max-w-md space-y-5">
          <div className="flex items-center justify-center gap-2.5">
            <BrandLogo size="md" shape="rounded" />
            <span className="font-semibold text-lg text-theme-primary">{t('brand')}</span>
          </div>

          <Card className="p-6 text-center space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-theme-muted text-theme-primary">
              {needsSeller ? <Store className="h-6 w-6" /> : <ShieldAlert className="h-6 w-6" />}
            </div>
            <div className="space-y-1.5">
              <h1 className="text-lg font-bold text-theme-primary">{title}</h1>
              <p className="text-sm text-theme-muted leading-relaxed">{subtitle}</p>
            </div>

            <div className="flex flex-col gap-2 pt-2">
              <Link to="/login" state={{ from: location.pathname }}>
                <Button className="w-full">
                  <LogIn className="h-4 w-4" />
                  {tr('Sotuvchi sifatida kirish', 'Войти в другой аккаунт')}
                </Button>
              </Link>
              {needsSeller && (
                <Link to="/apply-seller">
                  <Button variant="secondary" className="w-full">
                    <Store className="h-4 w-4" />
                    {t('auth.becomeSeller')}
                  </Button>
                </Link>
              )}
              <Link to="/">
                <Button variant="ghost" className="w-full">
                  <ArrowLeft className="h-4 w-4" />
                  {t('common.customerPanel')}
                </Button>
              </Link>
            </div>
          </Card>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
