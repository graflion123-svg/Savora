import { useEffect, useState } from 'react';
import { ClipboardList } from 'lucide-react';
import { api, getApiErrorMessage } from '../../lib/api';
import { formatUZS } from '../../lib/format';
import { useI18n } from '../../i18n/I18nContext';
import { ChatWorkspace } from '../../components/chat/ChatWorkspace';
import { Badge, Card, EmptyState, ErrorBanner, Spinner } from '../../components/ui/Primitives';

export function SellerOrdersPage() {
  const { locale, t, tr } = useI18n();
  const [orders, setOrders] = useState<{ id: string; orderNumber: string; status: string; totalUzs: number; customer: { fullName: string } }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get('/seller/orders')
      .then((res) => setOrders(res.data.data))
      .catch((err) => setError(getApiErrorMessage(err, tr('Buyurtmalarni yuklab bo‘lmadi', 'Не удалось загрузить заказы'))))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-charcoal-950">{t('seller.nav.orders')}</h1>
        <p className="text-sm text-neutral-500">
          {tr('Buyurtmalar holati va bajarilishini boshqarish.', 'Отслеживание и выполнение заказов.')}
        </p>
      </div>
      {loading && <Spinner label={t('common.loading')} />}
      {error && <ErrorBanner message={error} />}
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
            <Card key={o.id} className="p-4 flex items-center justify-between">
              <div>
                <p className="font-semibold text-sm">#{o.orderNumber}</p>
                <p className="text-xs text-neutral-500">{o.customer.fullName}</p>
              </div>
              <div className="flex items-center gap-3">
                <Badge tone="neutral">{o.status}</Badge>
                <span className="font-bold text-sm">{formatUZS(o.totalUzs, locale)}</span>
              </div>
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
