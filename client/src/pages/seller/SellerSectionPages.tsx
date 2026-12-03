import { useEffect, useState } from 'react';
import { ClipboardList } from 'lucide-react';
import { api, getApiErrorMessage } from '../../lib/api';
import { formatDateTime, formatUZS } from '../../lib/format';
import { useI18n } from '../../i18n/I18nContext';
import { useToast } from '../../context/ToastContext';
import { ChatWorkspace } from '../../components/chat/ChatWorkspace';
import { Badge, Button, Card, EmptyState, ErrorBanner, Spinner } from '../../components/ui/Primitives';

interface SellerOrderItem {
  id: string;
  titleSnap: string;
  quantity: number;
  unitPriceUzs: number;
  totalUzs: number;
}

interface SellerOrder {
  id: string;
  orderNumber: string;
  status: string;
  totalUzs: number;
  deliveryAddress: string;
  region: string;
  customerPhone: string;
  customerNotes: string | null;
  createdAt: string;
  customer: { id: string; fullName: string; username: string; phone: string };
  items: SellerOrderItem[];
}

export function SellerOrdersPage() {
  const { locale, t, tr } = useI18n();
  const { showToast } = useToast();
  const [orders, setOrders] = useState<SellerOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const loadOrders = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/seller/orders');
      setOrders(res.data.data);
    } catch (err) {
      setError(getApiErrorMessage(err, tr('Buyurtmalarni yuklab bo‘lmadi', 'Не удалось загрузить заказы')));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadOrders();
  }, []);

  const updateStatus = async (orderId: string, status: string) => {
    setUpdatingId(orderId);
    try {
      const res = await api.patch(`/seller/orders/${orderId}/status`, { status });
      setOrders((prev) => prev.map((o) => (o.id === orderId ? res.data.data : o)));
      showToast(tr('Buyurtma holati yangilandi', 'Статус заказа обновлён'), 'success');
    } catch (err) {
      showToast(getApiErrorMessage(err, tr('Holat yangilanmadi', 'Не удалось обновить статус')), 'error');
    } finally {
      setUpdatingId(null);
    }
  };

  const statusTone = (status: string): 'emerald' | 'amber' | 'red' | 'neutral' => {
    if (status === 'DELIVERED') return 'emerald';
    if (status === 'CANCELLED' || status === 'REFUNDED') return 'red';
    if (status === 'NEW' || status === 'ACCEPTED' || status === 'PREPARING' || status === 'SHIPPED') return 'amber';
    return 'neutral';
  };

  const statusLabel = (status: string) => {
    const map: Record<string, string> = {
      NEW: tr('Yangi', 'Новый'),
      ACCEPTED: tr('Qabul qilindi', 'Принят'),
      PREPARING: tr('Tayyorlanmoqda', 'Готовится'),
      SHIPPED: tr('Yo‘lga chiqdi', 'Отправлен'),
      DELIVERED: tr('Yetkazildi', 'Доставлен'),
      CANCELLED: tr('Bekor qilindi', 'Отменён'),
      REFUNDED: tr('Qaytarildi', 'Возврат'),
    };
    return map[status] || status;
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-theme-primary">{t('seller.nav.orders')}</h1>
        <p className="text-sm text-theme-muted">
          {tr('Buyurtmalar holati va bajarilishini boshqarish.', 'Отслеживание и выполнение заказов.')}
        </p>
      </div>
      {loading && <Spinner label={t('common.loading')} />}
      {error && <ErrorBanner message={error} onRetry={() => void loadOrders()} />}
      {!loading && !error && orders.length === 0 && (
        <EmptyState
          icon={<ClipboardList className="h-6 w-6" />}
          title={tr('Hozircha buyurtmalar yo‘q', 'Заказов пока нет')}
          description={tr('Mijozlardan tushgan buyurtmalar va ularning holati shu yerda ko‘rinadi.', 'Входящие заказы покупателей и их статусы будут отображаться здесь.')}
        />
      )}
      {!loading && !error && orders.length > 0 && (
        <div className="space-y-3">
          {orders.map((o) => (
            <Card key={o.id} className="p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-semibold text-sm text-theme-primary">#{o.orderNumber}</p>
                    <Badge tone={statusTone(o.status)}>{statusLabel(o.status)}</Badge>
                  </div>
                  <p className="text-xs text-theme-muted mt-1">
                    {o.customer.fullName} · {o.customerPhone} · {formatDateTime(o.createdAt, locale)}
                  </p>
                  <p className="text-xs text-theme-muted mt-0.5">
                    {o.region}, {o.deliveryAddress}
                  </p>
                  {o.customerNotes && (
                    <p className="text-xs text-theme-primary mt-1 italic">“{o.customerNotes}”</p>
                  )}
                </div>
                <span className="font-bold text-base text-theme-primary">
                  {formatUZS(o.totalUzs, locale)}
                </span>
              </div>

              {o.items.length > 0 && (
                <div className="rounded-xl bg-theme-muted/40 border border-theme px-3 py-2 text-xs text-theme-primary space-y-1">
                  {o.items.map((item) => (
                    <div key={item.id} className="flex items-center justify-between gap-2">
                      <span className="truncate">
                        {item.titleSnap} × {item.quantity}
                      </span>
                      <span className="font-medium shrink-0">{formatUZS(item.totalUzs, locale)}</span>
                    </div>
                  ))}
                </div>
              )}

              {o.status !== 'DELIVERED' && o.status !== 'CANCELLED' && o.status !== 'REFUNDED' && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {o.status === 'NEW' && (
                    <Button
                      size="sm"
                      loading={updatingId === o.id}
                      onClick={() => void updateStatus(o.id, 'ACCEPTED')}
                    >
                      {tr('Qabul qilish', 'Принять')}
                    </Button>
                  )}
                  {o.status === 'ACCEPTED' && (
                    <Button
                      size="sm"
                      loading={updatingId === o.id}
                      onClick={() => void updateStatus(o.id, 'PREPARING')}
                    >
                      {tr('Tayyorlash', 'Готовить')}
                    </Button>
                  )}
                  {(o.status === 'ACCEPTED' || o.status === 'PREPARING') && (
                    <Button
                      size="sm"
                      loading={updatingId === o.id}
                      onClick={() => void updateStatus(o.id, 'SHIPPED')}
                    >
                      {tr('Yo‘lga chiqarish', 'Отправить')}
                    </Button>
                  )}
                  {o.status === 'SHIPPED' && (
                    <Button
                      size="sm"
                      loading={updatingId === o.id}
                      onClick={() => void updateStatus(o.id, 'DELIVERED')}
                    >
                      {tr('Yetkazildi', 'Доставлен')}
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={updatingId === o.id}
                    onClick={() => void updateStatus(o.id, 'CANCELLED')}
                  >
                    {tr('Bekor qilish', 'Отменить')}
                  </Button>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export function SellerMessagesPage() {
  return <ChatWorkspace mode="seller" />;
}
