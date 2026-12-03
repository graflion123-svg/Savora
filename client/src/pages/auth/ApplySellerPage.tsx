import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { UZBEKISTAN_REGIONS } from '@savat/shared';
import { api, getApiErrorMessage } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useI18n } from '../../i18n/I18nContext';
import { Button, Card, ErrorBanner } from '../../components/ui/Primitives';

export function ApplySellerPage() {
  const { refreshUser } = useAuth();
  const { showToast } = useToast();
  const { tr } = useI18n();
  const navigate = useNavigate();

  const [businessName, setBusinessName] = useState('');
  const [storeName, setStoreName] = useState('');
  const [storeUsername, setStoreUsername] = useState('');
  const [region, setRegion] = useState<string>(UZBEKISTAN_REGIONS[0]);
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await api.post('/seller/apply', {
        businessName,
        storeName,
        storeUsername,
        region,
        description,
      });
      await refreshUser();
      showToast(tr('Ariza ko‘rib chiqish uchun yuborildi', 'Заявка отправлена на проверку администратору'), 'success');
      navigate('/seller', { replace: true });
    } catch (err) {
      setError(getApiErrorMessage(err, tr('Arizani yuborib bo‘lmadi', 'Не удалось отправить заявку')));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-charcoal-950">{tr("Savorada o'z do'koningizni oching", 'Откройте свой магазин на Savora')}</h1>
        <p className="mt-1 text-sm text-neutral-500">
          {tr(
            "Instagram yoki Telegram do'koningizni O'zbekistonning ijtimoiy savdo maydoniga olib keling.",
            'Перенесите свой магазин из Instagram или Telegram на социальный маркетплейс Узбекистана.',
          )}
        </p>
      </div>

      <Card className="p-6">
        {error && (
          <div className="mb-4">
            <ErrorBanner message={error} />
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="apply-business" className="block text-sm font-medium text-charcoal-900 mb-1">
              {tr('Biznes / Yuridik nomi', 'Название бизнеса / юр. лица')}
            </label>
            <input
              id="apply-business"
              type="text"
              required
              minLength={2}
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              className="field-input w-full min-h-12 rounded-xl border border-theme bg-theme-surface text-theme-primary px-3.5"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="apply-store-name" className="block text-sm font-medium text-charcoal-900 mb-1">
                {tr("Do'kon nomi", 'Название магазина')}
              </label>
              <input
                id="apply-store-name"
                type="text"
                required
                minLength={2}
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                className="field-input w-full min-h-12 rounded-xl border border-theme bg-theme-surface text-theme-primary px-3.5"
              />
            </div>

            <div>
              <label htmlFor="apply-store-username" className="block text-sm font-medium text-charcoal-900 mb-1">
                {tr("Do'kon havolasi (@username)", 'Адрес магазина (@username)')}
              </label>
              <input
                id="apply-store-username"
                type="text"
                required
                pattern="[a-zA-Z0-9._-]{3,32}"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                value={storeUsername}
                onChange={(e) => setStoreUsername(e.target.value)}
                className="field-input w-full min-h-12 rounded-xl border border-theme bg-theme-surface text-theme-primary px-3.5"
              />
            </div>
          </div>

          <div>
            <label htmlFor="apply-region" className="block text-sm font-medium text-charcoal-900 mb-1">
              {tr('Hudud', 'Регион')}
            </label>
            <select
              id="apply-region"
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              className="w-full min-h-12 rounded-xl border border-theme bg-theme-surface text-theme-primary px-3.5"
            >
              {UZBEKISTAN_REGIONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="apply-desc" className="block text-sm font-medium text-charcoal-900 mb-1">
              {tr("Do'kon tavsifi", 'Описание магазина')}
            </label>
            <textarea
              id="apply-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-theme bg-theme-surface text-theme-primary p-3.5"
            />
          </div>

          <Button type="submit" loading={submitting} size="lg" className="w-full">
            {tr("Sotuvchi arizasini yuborish", 'Отправить заявку продавца')}
          </Button>
        </form>
      </Card>
    </div>
  );
}
