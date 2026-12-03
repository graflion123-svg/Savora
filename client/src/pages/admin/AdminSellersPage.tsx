import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, getApiErrorMessage } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import { useI18n } from '../../i18n/I18nContext';
import { Badge, Button, Card, ErrorBanner, Spinner, VerifiedBadge } from '../../components/ui/Primitives';

interface AdminSellerRow {
  id: string;
  businessName: string;
  approvalStatus: 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED';
  subscriptionPlan: string;
  user: { fullName: string; username: string; phone: string };
  store: {
    id: string;
    name: string;
    username: string;
    status: string;
    isVerified: boolean;
    region: string;
    _count: { products: number; orders: number; posts: number };
  } | null;
}

export function AdminSellersPage() {
  const { showToast } = useToast();
  const { t, tr } = useI18n();
  const [sellers, setSellers] = useState<AdminSellerRow[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/admin/sellers', {
        params: statusFilter ? { status: statusFilter } : {},
      });
      setSellers(res.data.data);
    } catch (err) {
      setError(getApiErrorMessage(err, tr('Sotuvchilar yuklanmadi', 'Не удалось загрузить продавцов')));
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const updateApproval = async (
    sellerId: string,
    approvalStatus: 'APPROVED' | 'REJECTED' | 'SUSPENDED',
    isVerified?: boolean,
  ) => {
    try {
      await api.patch(`/admin/sellers/${sellerId}/approval`, {
        approvalStatus,
        ...(isVerified !== undefined ? { isVerified } : {}),
      });
      showToast(`${tr('Sotuvchi holati yangilandi', 'Статус продавца обновлён')}: ${approvalStatus}`, 'success');
      await load();
    } catch (err) {
      showToast(getApiErrorMessage(err, tr('Sotuvchini yangilab bo‘lmadi', 'Не удалось обновить продавца')), 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-charcoal-950">{t('admin.nav.sellers')}</h1>
          <p className="text-sm text-neutral-500">
            {tr(
              'Sotuvchi arizalarini ko‘rib chiqing, do‘konlarni tasdiqlang va boshqaring.',
              'Рассматривайте заявки продавцов, верифицируйте и управляйте магазинами.',
            )}
          </p>
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="min-h-11 rounded-xl border border-theme bg-theme-surface text-theme-primary px-3 text-sm"
        >
          <option value="">{tr('Barcha arizalar', 'Все заявки')}</option>
          <option value="PENDING">{tr('Tasdiqlash kutilmoqda', 'Ожидает проверки')}</option>
          <option value="APPROVED">{tr('Tasdiqlangan', 'Одобрен')}</option>
          <option value="REJECTED">{tr('Rad etilgan', 'Отклонён')}</option>
          <option value="SUSPENDED">{tr('To‘xtatilgan', 'Приостановлен')}</option>
        </select>
      </div>

      {loading && <Spinner label={t('common.loading')} />}
      {error && <ErrorBanner message={error} onRetry={() => void load()} />}

      {!loading && !error && (
        <div className="space-y-3">
          {sellers.map((s) => (
            <Card key={s.id} className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="font-semibold text-charcoal-950">
                    {s.store?.name || s.businessName}
                  </h2>
                  {s.store?.isVerified && <VerifiedBadge />}
                  <Badge
                    tone={
                      s.approvalStatus === 'APPROVED'
                        ? 'emerald'
                        : s.approvalStatus === 'PENDING'
                          ? 'amber'
                          : 'red'
                    }
                  >
                    {s.approvalStatus}
                  </Badge>
                  <Badge tone="neutral">{s.subscriptionPlan}</Badge>
                </div>
                <p className="text-xs text-neutral-500">
                  {tr('Egasi', 'Владелец')}: {s.user.fullName} (@{s.user.username}) · {s.user.phone} ·{' '}
                  {s.store ? `@${s.store.username} (${s.store.region})` : tr('Do‘konsiz', 'Без магазина')}
                </p>
                {s.store && (
                  <p className="text-xs text-neutral-500">
                    {s.store._count.products} {tr('mahsulot', 'товаров')} · {s.store._count.posts} {tr('post', 'постов')} ·{' '}
                    {s.store._count.orders} {tr('buyurtma', 'заказов')}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                {s.store && (
                  <Link to={`/store/${s.store.username}`}>
                    <Button size="sm" variant="secondary">
                      {t('common.visitStore')}
                    </Button>
                  </Link>
                )}
                {s.approvalStatus !== 'APPROVED' && (
                  <Button size="sm" onClick={() => void updateApproval(s.id, 'APPROVED', true)}>
                    {tr('Tasdiqlash', 'Одобрить')}
                  </Button>
                )}
                {s.approvalStatus === 'APPROVED' && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => void updateApproval(s.id, 'APPROVED', !s.store?.isVerified)}
                  >
                    {s.store?.isVerified ? tr('Belgi olib tashlash', 'Снять галочку') : tr('Tasdiq belgisi berish', 'Выдать галочку')}
                  </Button>
                )}
                {s.approvalStatus === 'PENDING' && (
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => void updateApproval(s.id, 'REJECTED')}
                  >
                    {tr('Rad etish', 'Отклонить')}
                  </Button>
                )}
                {s.approvalStatus !== 'SUSPENDED' && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => void updateApproval(s.id, 'SUSPENDED')}
                  >
                    {tr('To‘xtatish', 'Приостановить')}
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
