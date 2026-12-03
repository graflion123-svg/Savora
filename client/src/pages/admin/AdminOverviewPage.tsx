import { useEffect, useState } from 'react';
import {
  Users,
  Store,
  ShoppingBag,
  Receipt,
  Flag,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Cell,
} from 'recharts';
import { api, getApiErrorMessage } from '../../lib/api';
import { formatDateTime, formatUZS } from '../../lib/format';
import { useI18n } from '../../i18n/I18nContext';
import { useTheme } from '../../context/ThemeContext';
import { Card, ErrorBanner, Spinner, StatCard, Badge } from '../../components/ui/Primitives';

interface AdminOverviewDTO {
  metrics: {
    totalUsers: number;
    totalSellers: number;
    verifiedSellers: number;
    unverifiedSellers: number;
    pendingSellers: number;
    activeStores: number;
    totalProducts: number;
    totalPosts: number;
    totalVideos: number;
    totalOrders: number;
    totalRevenueUzs: number;
    platformCommissionsUzs: number;
    pendingReports: number;
    suspendedAccounts: number;
  };
  recentLogs: {
    id: string;
    action: string;
    targetType: string;
    createdAt: string;
    actor: { fullName: string; username: string };
  }[];
}

export function AdminOverviewPage() {
  const { locale, t, tr } = useI18n();
  const { resolved } = useTheme();
  const [data, setData] = useState<AdminOverviewDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/admin/overview');
      setData(res.data.data);
    } catch (err) {
      setError(getApiErrorMessage(err, tr('Admin paneli yuklanmadi', 'Не удалось загрузить обзор')));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  if (loading) return <Spinner label={t('common.loading')} />;
  if (error || !data) return <ErrorBanner message={error || tr('Ma’lumotlarni yuklab bo‘lmadi', 'Не удалось загрузить данные')} onRetry={() => void load()} />;

  const m = data.metrics;
  const primaryBar = resolved === 'dark' ? '#B9A77D' : '#263C32';
  const secondaryBar = resolved === 'dark' ? '#6D8576' : '#657D70';

  const chartData = [
    { name: tr('Foydalanuvchi', 'Польз.'), count: m.totalUsers },
    { name: tr('Sotuvchi', 'Продавцы'), count: m.totalSellers },
    { name: tr('Do‘kon', 'Магазины'), count: m.activeStores },
    { name: tr('Tovar', 'Товары'), count: m.totalProducts },
    { name: tr('Post', 'Посты'), count: m.totalPosts },
    { name: tr('Buyurtma', 'Заказы'), count: m.totalOrders },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-theme-primary">{t('admin.nav.overview')}</h1>
        <p className="text-sm text-theme-muted">
          {tr(
            'Platforma umumiy holati, sotuvchilarni tasdiqlash navbati va xavfsizlik ko‘rsatkichlari.',
            'Состояние маркетплейса, очередь проверки продавцов и метрики безопасности.',
          )}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label={tr('Jami foydalanuvchilar', 'Всего пользователей')}
          value={m.totalUsers}
          hint={`${tr('Bloklangan', 'Заблокировано')}: ${m.suspendedAccounts}`}
          icon={<Users className="h-5 w-5" />}
        />
        <StatCard
          label={tr('Sotuvchilar va do‘konlar', 'Продавцы и магазины')}
          value={m.totalSellers}
          hint={`${tr('Tasdiqlangan', 'Проверено')}: ${m.verifiedSellers} · ${tr('Kutilmoqda', 'Ожидает')}: ${m.pendingSellers}`}
          icon={<Store className="h-5 w-5" />}
        />
        <StatCard
          label={tr('Katalog va kontent', 'Каталог и контент')}
          value={m.totalProducts}
          hint={`${tr('Postlar', 'Посты')}: ${m.totalPosts} · ${tr('Videolar', 'Видео')}: ${m.totalVideos}`}
          icon={<ShoppingBag className="h-5 w-5" />}
        />
        <StatCard
          label={tr('Tushum va komissiya', 'Выручка и комиссия')}
          value={formatUZS(m.totalRevenueUzs, locale)}
          hint={`${tr('Komissiya', 'Комиссия')}: ${formatUZS(m.platformCommissionsUzs, locale)}`}
          icon={<TrendingUp className="h-5 w-5" />}
        />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Card className="p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-theme-muted">{tr('Faol do‘konlar', 'Активные магазины')}</p>
            <p className="text-lg font-bold text-theme-primary">{m.activeStores}</p>
          </div>
          <Store className="h-5 w-5 text-theme-accent" />
        </Card>
        <Card className="p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-theme-muted">{tr('Jami buyurtmalar', 'Всего заказов')}</p>
            <p className="text-lg font-bold text-theme-primary">{m.totalOrders}</p>
          </div>
          <Receipt className="h-5 w-5 text-theme-accent" />
        </Card>
        <Card className="p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-theme-muted">{tr('Kutilayotgan shikoyatlar', 'Открытые жалобы')}</p>
            <p className="text-lg font-bold text-theme-primary">{m.pendingReports}</p>
          </div>
          <Flag className="h-5 w-5 text-amber-500" />
        </Card>
        <Card className="p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-theme-muted">{tr('Tasdiqlanmagan sotuvchilar', 'Непроверенные продавцы')}</p>
            <p className="text-lg font-bold text-theme-primary">{m.unverifiedSellers}</p>
          </div>
          <ShieldAlert className="h-5 w-5 text-theme-muted" />
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Compact & Refined Platform Entities Widget */}
        <Card className="p-5 lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-theme-primary">{tr('Platforma ko‘rsatkichlari', 'Объекты платформы')}</h2>
              <p className="text-xs text-theme-muted">{tr('Ekotizimdagi jonli statistika', 'Живая сводка маркетплейса')}</p>
            </div>
            <Badge tone="neutral">{chartData.reduce((s, d) => s + d.count, 0)} {tr('ta yozuv', 'записей')}</Badge>
          </div>

          {/* Compact pill distribution strip */}
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {chartData.map((item) => (
              <div
                key={item.name}
                className="rounded-xl border border-theme bg-theme-muted/50 px-2.5 py-2 text-center"
              >
                <p className="text-base font-bold text-theme-primary tabular-nums">{item.count}</p>
                <p className="text-[11px] font-medium text-theme-muted">{item.name}</p>
              </div>
            ))}
          </div>

          <div className="h-44 w-full pt-1">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} barSize={28}>
                <XAxis
                  dataKey="name"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11, fill: primaryBar }}
                />
                <YAxis
                  allowDecimals={false}
                  axisLine={false}
                  tickLine={false}
                  width={26}
                  tick={{ fontSize: 11, fill: secondaryBar }}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(185, 167, 125, 0.10)' }}
                  contentStyle={{
                    borderRadius: 12,
                    border: '1px solid rgba(185, 167, 125, 0.3)',
                    backgroundColor: resolved === 'dark' ? '#1E2E26' : '#FAF7F0',
                    color: resolved === 'dark' ? '#F3EFE5' : '#263C32',
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="count" radius={[8, 8, 8, 8]}>
                  {chartData.map((_, i) => (
                    <Cell key={i} fill={i % 2 === 0 ? primaryBar : secondaryBar} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5 lg:col-span-5">
          <h2 className="text-base font-semibold text-theme-primary mb-3">{tr('So‘nggi amallar jurnali', 'Последние действия')}</h2>
          <div className="space-y-2.5">
            {data.recentLogs.length === 0 ? (
              <p className="text-sm text-theme-muted">{tr('Hali yozilgan amallar yo‘q.', 'Записей пока нет.')}</p>
            ) : (
              data.recentLogs.map((log) => (
                <div key={log.id} className="border-b border-theme pb-2 last:border-0 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <Badge tone="neutral">{log.action}</Badge>
                    <span className="text-theme-muted">{formatDateTime(log.createdAt, locale)}</span>
                  </div>
                  <p className="mt-1 text-theme-primary">
                    @{log.actor.username} ({log.targetType})
                  </p>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
