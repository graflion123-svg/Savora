import { useEffect, useState } from 'react';
import { ShieldAlert, Receipt, Flag, Settings, ScrollText } from 'lucide-react';
import { api, getApiErrorMessage } from '../../lib/api';
import { formatDateTime, formatUZS } from '../../lib/format';
import { useToast } from '../../context/ToastContext';
import { useI18n } from '../../i18n/I18nContext';
import { Badge, Button, Card, EmptyState, ErrorBanner, Spinner } from '../../components/ui/Primitives';

export function AdminModerationPage() {
  const { t, tr } = useI18n();
  const [posts, setPosts] = useState<{ id: string; type: string; status: string; caption: string | null; store: { name: string; username: string } }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get('/admin/moderation')
      .then((res) => setPosts(res.data.data))
      .catch((err) => setError(getApiErrorMessage(err, tr('Moderatsiya navbati yuklanmadi', 'Не удалось загрузить очередь модерации'))))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-charcoal-950">{t('admin.nav.moderation')}</h1>
        <p className="text-sm text-neutral-500">{tr('Kontent va video moderatsiyasi.', 'Модерация постов и видео.')}</p>
      </div>
      {loading && <Spinner label={t('common.loading')} />}
      {error && <ErrorBanner message={error} />}
      {!loading && !error && posts.length === 0 && (
        <EmptyState
          icon={<ShieldAlert className="h-6 w-6" />}
          title={tr('Tekshirish uchun kontent yo‘q', 'Нет контента для проверки')}
          description={tr('Joylangan post va videolar shu yerda ko‘rinadi.', 'Опубликованные посты и видео появятся здесь.')}
        />
      )}
      {!loading && !error && posts.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {posts.map((p) => (
            <Card key={p.id} className="p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-charcoal-950">{p.store.name} (@{p.store.username})</span>
                <Badge tone="neutral">{p.type} · {p.status}</Badge>
              </div>
              <p className="text-sm text-theme-muted">{p.caption || tr('Tavsifsiz', 'Без описания')}</p>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export function AdminOrdersPage() {
  const { locale, t, tr } = useI18n();
  const [orders, setOrders] = useState<{ id: string; orderNumber: string; status: string; totalUzs: number; store: { name: string }; customer: { fullName: string } }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get('/admin/orders')
      .then((res) => setOrders(res.data.data))
      .catch((err) => setError(getApiErrorMessage(err, tr('Buyurtmalar yuklanmadi', 'Не удалось загрузить заказы'))))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-charcoal-950">{t('admin.nav.orders')}</h1>
        <p className="text-sm text-neutral-500">{tr('Platformadagi buyurtmalar va tranzaksiyalar nazorati.', 'Мониторинг заказов и транзакций на платформе.')}</p>
      </div>
      {loading && <Spinner label={t('common.loading')} />}
      {error && <ErrorBanner message={error} />}
      {!loading && !error && orders.length === 0 && (
        <EmptyState
          icon={<Receipt className="h-6 w-6" />}
          title={tr('Hozircha buyurtmalar yo‘q', 'Заказов пока нет')}
          description={tr('Barcha do‘konlardagi buyurtmalar va to‘lovlar shu yerda ko‘rinadi.', 'Заказы и платежи по всем магазинам появятся здесь.')}
        />
      )}
      {!loading && !error && orders.length > 0 && (
        <div className="space-y-2">
          {orders.map((o) => (
            <Card key={o.id} className="p-4 flex items-center justify-between">
              <span className="text-sm font-medium">#{o.orderNumber} · {o.customer.fullName} → {o.store.name}</span>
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

export function AdminReportsPage() {
  const { t, tr } = useI18n();
  const [data, setData] = useState<{ reports: unknown[]; complaints: unknown[] }>({ reports: [], complaints: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get('/admin/reports')
      .then((res) => setData(res.data.data))
      .catch((err) => setError(getApiErrorMessage(err, tr('Shikoyatlar yuklanmadi', 'Не удалось загрузить жалобы'))))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-charcoal-950">{t('admin.nav.reports')}</h1>
        <p className="text-sm text-neutral-500">{tr('Kontent shikoyatlari va nizolarni ko‘rib chiqish.', 'Жалобы на контент и разрешение споров.')}</p>
      </div>
      {loading && <Spinner label={t('common.loading')} />}
      {error && <ErrorBanner message={error} />}
      {!loading && !error && data.reports.length === 0 && data.complaints.length === 0 && (
        <EmptyState
          icon={<Flag className="h-6 w-6" />}
          title={tr('Ochiq shikoyat va nizolar yo‘q', 'Нет открытых жалоб и споров')}
          description={tr('Yuborilgan shikoyatlar tekshirish uchun shu yerda ko‘rinadi.', 'Отправленные жалобы и обращения появятся здесь.')}
        />
      )}
    </div>
  );
}

export function AdminSettingsPage() {
  const { showToast } = useToast();
  const { t, tr } = useI18n();
  const [commissionRate, setCommissionRate] = useState('5');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api
      .get('/admin/settings')
      .then((res) => {
        const list = res.data.data as { key: string; value: { rate?: number } }[];
        const found = list.find((s) => s.key === 'platform_commission_percent');
        if (found?.value?.rate !== undefined) {
          setCommissionRate(String(found.value.rate));
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.put('/admin/settings', {
        key: 'platform_commission_percent',
        value: { rate: Number(commissionRate) },
      });
      showToast(tr('Platforma komissiyasi saqlandi', 'Комиссия платформы сохранена'), 'success');
    } catch (err) {
      showToast(getApiErrorMessage(err, tr('Sozlamani saqlab bo‘lmadi', 'Не удалось сохранить настройку')), 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Spinner label={t('common.loading')} />;

  return (
    <div className="space-y-5 max-w-xl">
      <div>
        <h1 className="text-2xl font-bold text-charcoal-950">{t('admin.nav.settings')}</h1>
        <p className="text-sm text-neutral-500">{tr('Platforma komissiyasi, toifalar va qoidalarni sozlash.', 'Настройка комиссий платформы, категорий и правил.')}</p>
      </div>

      <Card className="p-6">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-charcoal-950">
            <Settings className="h-4 w-4" />
            <span>{tr('Platforma komissiyasi (%)', 'Комиссия платформы (%)')}</span>
          </div>
          <input
            type="number"
            min="0"
            max="50"
            step="0.5"
            value={commissionRate}
            onChange={(e) => setCommissionRate(e.target.value)}
            className="w-full min-h-11 rounded-xl border border-theme bg-theme-surface text-theme-primary px-3.5"
          />
          <Button type="submit" loading={saving}>
            {t('common.save')}
          </Button>
        </form>
      </Card>
    </div>
  );
}

export function AdminLogsPage() {
  const { locale, t, tr } = useI18n();
  const [logs, setLogs] = useState<{ id: string; action: string; targetType: string; targetId: string | null; ipAddress: string | null; createdAt: string; actor: { username: string; fullName: string } }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get('/admin/logs')
      .then((res) => setLogs(res.data.data.items))
      .catch((err) => setError(getApiErrorMessage(err, tr('Jurnal yuklanmadi', 'Не удалось загрузить журнал'))))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-charcoal-950">{t('admin.nav.logs')}</h1>
        <p className="text-sm text-neutral-500">{tr('Ma’muriy va xavfsizlik amallari jurnali.', 'Неизменяемый журнал действий администраторов и безопасности.')}</p>
      </div>
      {loading && <Spinner label={t('common.loading')} />}
      {error && <ErrorBanner message={error} />}
      {!loading && !error && logs.length === 0 && (
        <EmptyState
          icon={<ScrollText className="h-6 w-6" />}
          title={tr('Hozircha yozuvlar yo‘q', 'Записей пока нет')}
          description={tr('Admin amallari va xavfsizlik hodisalari shu yerda qayd etiladi.', 'Действия администраторов и события безопасности фиксируются здесь.')}
        />
      )}
      {!loading && !error && logs.length > 0 && (
        <Card className="overflow-hidden">
          <div className="divide-y divide-theme">
            {logs.map((log) => (
              <div key={log.id} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
                <div>
                  <div className="flex items-center gap-2">
                    <Badge tone="charcoal">{log.action}</Badge>
                    <span className="text-xs text-neutral-500">
                      {log.targetType} {log.targetId ? `(${log.targetId})` : ''}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-neutral-600">
                    {tr('Ijrochi', 'Исполнитель')}: {log.actor.fullName} (@{log.actor.username}) · IP: {log.ipAddress || 'local'}
                  </p>
                </div>
                <span className="text-xs text-theme-muted shrink-0">
                  {formatDateTime(log.createdAt, locale)}
                </span>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
