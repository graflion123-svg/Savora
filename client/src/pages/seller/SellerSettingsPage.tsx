import React, { useEffect, useState } from 'react';
import { UZBEKISTAN_REGIONS } from '@savat/shared';
import { api, getApiErrorMessage } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useI18n } from '../../i18n/I18nContext';
import { Badge, Button, Card, ErrorBanner, Spinner } from '../../components/ui/Primitives';

interface StoreSettingsDTO {
  name: string;
  username: string;
  description: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
  telegramHandle: string | null;
  instagramHandle: string | null;
  region: string;
  address: string | null;
  deliveryInfo: string | null;
  workingHours: string | null;
  verification: {
    phoneStatus: string;
    identityStatus: string;
    businessStatus: string;
  } | null;
}

export function SellerSettingsPage() {
  const { user, refreshUser } = useAuth();
  const { showToast } = useToast();
  const { t, tr } = useI18n();

  const [store, setStore] = useState<StoreSettingsDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [description, setDescription] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [telegramHandle, setTelegramHandle] = useState('');
  const [instagramHandle, setInstagramHandle] = useState('');
  const [region, setRegion] = useState('Tashkent City');
  const [address, setAddress] = useState('');
  const [deliveryInfo, setDeliveryInfo] = useState('');
  const [workingHours, setWorkingHours] = useState('');

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/seller/store');
      const d = res.data.data as StoreSettingsDTO;
      setStore(d);
      setName(d.name);
      setUsername(d.username);
      setDescription(d.description || '');
      setContactPhone(d.contactPhone || '');
      setContactEmail(d.contactEmail || '');
      setTelegramHandle(d.telegramHandle || '');
      setInstagramHandle(d.instagramHandle || '');
      setRegion(d.region);
      setAddress(d.address || '');
      setDeliveryInfo(d.deliveryInfo || '');
      setWorkingHours(d.workingHours || '');
    } catch (err) {
      setError(getApiErrorMessage(err, tr('Do‘kon sozlamalari yuklanmadi', 'Не удалось загрузить настройки магазина')));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.patch('/seller/store', {
        name,
        username,
        description: description.trim() || null,
        contactPhone: contactPhone.trim() || null,
        contactEmail: contactEmail.trim() || null,
        telegramHandle: telegramHandle.trim() || null,
        instagramHandle: instagramHandle.trim() || null,
        region,
        address: address.trim() || null,
        deliveryInfo: deliveryInfo.trim() || null,
        workingHours: workingHours.trim() || null,
      });
      await refreshUser();
      await load();
      showToast(tr('Do‘kon sozlamalari saqlandi', 'Настройки магазина сохранены'), 'success');
    } catch (err) {
      showToast(getApiErrorMessage(err, tr('Saqlashda xatolik yuz berdi', 'Ошибка при сохранении настроек')), 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Spinner label={t('common.loading')} />;
  if (error || !store) return <ErrorBanner message={error || tr('Do‘kon topilmadi', 'Магазин не найден')} onRetry={() => void load()} />;

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-charcoal-950">{t('seller.settings')}</h1>
        <p className="text-sm text-neutral-500">
          {tr(
            'Do‘kon vitrinasi, ijtimoiy tarmoqlar, yetkazib berish va tasdiqlash holatini sozlang.',
            'Настройте витрину магазина, соцсети, доставку и статус проверки.',
          )}
        </p>
      </div>

      {/* Verification & Subscription Overview */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Card className="p-5 space-y-2">
          <h2 className="text-sm font-semibold text-charcoal-950">{tr('Tasdiqlash holati', 'Статус верификации')}</h2>
          <div className="flex flex-wrap gap-2 text-xs">
            <Badge tone={store.verification?.phoneStatus === 'APPROVED' ? 'emerald' : 'amber'}>
              {tr('Telefon', 'Телефон')}: {store.verification?.phoneStatus || 'NOT_SUBMITTED'}
            </Badge>
            <Badge tone={store.verification?.identityStatus === 'APPROVED' ? 'emerald' : 'amber'}>
              {tr('Shaxs', 'Личность')}: {store.verification?.identityStatus || 'NOT_SUBMITTED'}
            </Badge>
            <Badge tone={store.verification?.businessStatus === 'APPROVED' ? 'emerald' : 'amber'}>
              {tr('Biznes', 'Бизнес')}: {store.verification?.businessStatus || 'NOT_SUBMITTED'}
            </Badge>
          </div>
        </Card>

        <Card className="p-5 space-y-2">
          <h2 className="text-sm font-semibold text-charcoal-950">{tr('Obuna tarifi', 'Тарифный план')}</h2>
          <div className="flex items-center justify-between">
            <Badge tone="charcoal">{user?.sellerProfile?.subscriptionPlan || 'FREE'} {tr('Tarif', 'План')}</Badge>
            <span className="text-xs text-neutral-500">{tr('Tarif boshqaruvi', 'Управление тарифом')}</span>
          </div>
        </Card>
      </div>

      <Card className="p-6">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="st-name" className="block text-sm font-medium text-charcoal-900 mb-1">
                {tr("Do'kon nomi", 'Название магазина')}
              </label>
              <input
                id="st-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full min-h-11 rounded-xl border border-theme bg-theme-surface text-theme-primary px-3.5"
              />
            </div>

            <div>
              <label htmlFor="st-username" className="block text-sm font-medium text-charcoal-900 mb-1">
                {tr("Do'kon havolasi (@username)", 'Адрес магазина (@username)')}
              </label>
              <input
                id="st-username"
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full min-h-11 rounded-xl border border-theme bg-theme-surface text-theme-primary px-3.5"
              />
            </div>

            <div>
              <label htmlFor="st-phone" className="block text-sm font-medium text-charcoal-900 mb-1">
                {tr('Aloqa telefoni', 'Контактный телефон')}
              </label>
              <input
                id="st-phone"
                type="tel"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                className="w-full min-h-11 rounded-xl border border-theme bg-theme-surface text-theme-primary px-3.5"
              />
            </div>

            <div>
              <label htmlFor="st-email" className="block text-sm font-medium text-charcoal-900 mb-1">
                {tr('Aloqa emaili', 'Контактный email')}
              </label>
              <input
                id="st-email"
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                className="w-full min-h-11 rounded-xl border border-theme bg-theme-surface text-theme-primary px-3.5"
              />
            </div>

            <div>
              <label htmlFor="st-tg" className="block text-sm font-medium text-charcoal-900 mb-1">
                Telegram
              </label>
              <input
                id="st-tg"
                type="text"
                value={telegramHandle}
                onChange={(e) => setTelegramHandle(e.target.value)}
                className="w-full min-h-11 rounded-xl border border-theme bg-theme-surface text-theme-primary px-3.5"
              />
            </div>

            <div>
              <label htmlFor="st-ig" className="block text-sm font-medium text-charcoal-900 mb-1">
                Instagram
              </label>
              <input
                id="st-ig"
                type="text"
                value={instagramHandle}
                onChange={(e) => setInstagramHandle(e.target.value)}
                className="w-full min-h-11 rounded-xl border border-theme bg-theme-surface text-theme-primary px-3.5"
              />
            </div>

            <div>
              <label htmlFor="st-region" className="block text-sm font-medium text-charcoal-900 mb-1">
                {tr('Hudud', 'Регион')}
              </label>
              <select
                id="st-region"
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                className="w-full min-h-11 rounded-xl border border-theme bg-theme-surface text-theme-primary px-3.5"
              >
                {UZBEKISTAN_REGIONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="st-hours" className="block text-sm font-medium text-charcoal-900 mb-1">
                {tr('Ish vaqti', 'Режим работы')}
              </label>
              <input
                id="st-hours"
                type="text"
                value={workingHours}
                onChange={(e) => setWorkingHours(e.target.value)}
                className="w-full min-h-11 rounded-xl border border-theme bg-theme-surface text-theme-primary px-3.5"
              />
            </div>
          </div>

          <div>
            <label htmlFor="st-address" className="block text-sm font-medium text-charcoal-900 mb-1">
              {tr('Manzil', 'Адрес')}
            </label>
            <input
              id="st-address"
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full min-h-11 rounded-xl border border-theme bg-theme-surface text-theme-primary px-3.5"
            />
          </div>

          <div>
            <label htmlFor="st-delivery" className="block text-sm font-medium text-charcoal-900 mb-1">
              {tr("Yetkazib berish ma'lumoti", 'Информация о доставке')}
            </label>
            <input
              id="st-delivery"
              type="text"
              value={deliveryInfo}
              onChange={(e) => setDeliveryInfo(e.target.value)}
              className="w-full min-h-11 rounded-xl border border-theme bg-theme-surface text-theme-primary px-3.5"
            />
          </div>

          <div>
            <label htmlFor="st-desc" className="block text-sm font-medium text-charcoal-900 mb-1">
              {tr("Do'kon tavsifi", 'Описание магазина')}
            </label>
            <textarea
              id="st-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-theme bg-theme-surface text-theme-primary p-3.5"
            />
          </div>

          <Button type="submit" loading={saving}>
            {t('common.save')}
          </Button>
        </form>
      </Card>
    </div>
  );
}
