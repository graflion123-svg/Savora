import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import {
  TrendingUp,
  ShoppingBag,
  Users,
  Eye,
  AlertTriangle,
  Package,
  Plus,
  Clapperboard,
  ImagePlus,
  RefreshCw,
} from 'lucide-react';
import { api, getApiErrorMessage } from '../../lib/api';
import { formatDateTime, formatUZS } from '../../lib/format';
import { useI18n } from '../../i18n/I18nContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { Modal } from '../../components/ui/Modal';
import {
  Badge,
  Button,
  Card,
  ErrorBanner,
  Spinner,
  StatCard,
} from '../../components/ui/Primitives';

interface SellerDashboardDTO {
  approvalStatus: string;
  subscriptionPlan: string;
  store: {
    name: string;
    username: string;
    followerCount: number;
    profileVisits: number;
    ratingAvg: number;
    isVerified: boolean;
  };
  metrics: {
    totalRevenueUzs: number;
    pendingRevenueUzs: number;
    todayRevenueUzs: number;
    monthlyRevenueUzs: number;
    totalOrders: number;
    pendingOrders: number;
    completedOrders: number;
    cancelledOrders: number;
    totalProducts: number;
    totalPosts: number;
    totalCustomers: number;
    totalConversations: number;
    storeFollowers: number;
    productViews: number;
    postViews: number;
    totalViews: number;
    likesCount: number;
    commentsCount: number;
    sharesCount: number;
    totalSaves: number;
    postEngagement: number;
  };
  revenueSeries: { date: string; revenueUzs: number; orders: number }[];
  lowStockAlerts: { id: string; quantityAvailable: number; product: { title: string; sku: string | null } }[];
  recentOrders: {
    id: string;
    orderNumber: string;
    status: string;
    totalUzs: number;
    customer: { fullName: string; username: string };
  }[];
}

interface FollowerItem {
  followedAt: string;
  user: {
    id: string;
    fullName: string;
    username: string;
    avatarUrl: string | null;
  };
}

export function SellerDashboardPage() {
  const { locale, t, tr } = useI18n();
  const { resolved } = useTheme();
  const { showToast } = useToast();
  const [data, setData] = useState<SellerDashboardDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [followersOpen, setFollowersOpen] = useState(false);
  const [followers, setFollowers] = useState<FollowerItem[]>([]);
  const [followersLoading, setFollowersLoading] = useState(false);

  const loadDashboard = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/seller/dashboard');
      setData(res.data.data);
    } catch (err) {
      setError(getApiErrorMessage(err, tr('Sotuvchi paneli yuklanmadi', 'Не удалось загрузить панель продавца')));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDashboard();
  }, []);

  const openFollowersModal = async () => {
    setFollowersOpen(true);
    setFollowersLoading(true);
    try {
      const res = await api.get('/seller/followers');
      setFollowers(res.data.data);
    } catch (err) {
      showToast(getApiErrorMessage(err, tr('Obunachilar yuklanmadi', 'Не удалось загрузить подписчиков')), 'error');
    } finally {
      setFollowersLoading(false);
    }
  };

  if (loading) return <Spinner label={t('common.loading')} />;
  if (error || !data) return <ErrorBanner message={error || tr('Boshqaruv panelini yuklab bo‘lmadi', 'Не удалось загрузить данные')} onRetry={() => void loadDashboard()} />;

  const chartColor = resolved === 'dark' ? '#B9A77D' : '#263C32';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-theme-primary">{t('seller.nav.dashboard')}</h1>
          <p className="text-sm text-theme-muted">
            {tr('Jonli do‘kon ko‘rsatkichlari:', 'Показатели магазина:')} <strong>{data.store.name}</strong> (@{data.store.username})
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone={data.store.isVerified ? 'emerald' : 'neutral'}>
            {data.store.isVerified ? tr('Tasdiqlangan do‘kon', 'Проверенный магазин') : tr('Tasdiqlash kutilmoqda', 'На проверке')}
          </Badge>
          <Button size="sm" variant="secondary" onClick={() => void loadDashboard()}>
            <RefreshCw className="h-3.5 w-3.5" />
            {tr('Yangilash', 'Обновить')}
          </Button>
        </div>
      </div>

      {/* Beginner-friendly Quick Actions */}
      <Card className="p-4 sm:p-5 bg-theme-muted/60">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-theme-primary">{tr('Tezkor harakatlar', 'Быстрые действия')}</h2>
            <p className="text-xs text-theme-muted mt-0.5">
              {tr(
                "1) Mahsulot qo'shing → 2) Reels video yoki post yuklang va mahsulotni biriktiring.",
                '1) Добавьте товар → 2) Загрузите Reels или пост и прикрепите товар.',
              )}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/seller/products?new=1">
              <Button size="sm" variant="secondary">
                <Plus className="h-4 w-4" />
                {t('seller.quickAddProduct')}
              </Button>
            </Link>
            <Link to="/seller/studio?new=video">
              <Button size="sm">
                <Clapperboard className="h-4 w-4" />
                {t('seller.quickUploadReel')}
              </Button>
            </Link>
            <Link to="/seller/studio?new=photo">
              <Button size="sm" variant="secondary">
                <ImagePlus className="h-4 w-4" />
                {t('seller.quickUploadPost')}
              </Button>
            </Link>
          </div>
        </div>
      </Card>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label={tr('Umumiy tushum', 'Общая выручка')}
          value={formatUZS(data.metrics.totalRevenueUzs, locale)}
          hint={
            data.metrics.pendingRevenueUzs > 0
              ? `${tr('Oylik', 'Месяц')}: ${formatUZS(data.metrics.monthlyRevenueUzs, locale)} · ${tr('Yangi', 'Новые')}: ${formatUZS(data.metrics.pendingRevenueUzs, locale)}`
              : `${tr('Oylik', 'За месяц')}: ${formatUZS(data.metrics.monthlyRevenueUzs, locale)}`
          }
          icon={<TrendingUp className="h-5 w-5" />}
        />
        <StatCard
          label={tr('Buyurtmalar', 'Заказы')}
          value={data.metrics.totalOrders}
          hint={`${tr('Kutilmoqda', 'В работе')}: ${data.metrics.pendingOrders} · ${tr('Bajarildi', 'Выполнено')}: ${data.metrics.completedOrders}`}
          icon={<ShoppingBag className="h-5 w-5" />}
        />
        <StatCard
          label={tr('Do‘kon obunachilari', 'Подписчики магазина')}
          value={data.metrics.storeFollowers}
          hint={tr("Obunachilar ro'yxatini ko'rish →", 'Открыть список подписчиков →')}
          icon={<Users className="h-5 w-5" />}
          onClick={() => void openFollowersModal()}
        />
        <StatCard
          label={tr("Ko‘rishlar va faollik", 'Просмотры и вовлечённость')}
          value={data.metrics.totalViews}
          hint={`${tr('Tovar', 'Товары')}: ${data.metrics.productViews} · ${tr('Post/Reels', 'Посты')}: ${data.metrics.postViews} · ${tr('Faollik', 'Реакции')}: ${data.metrics.postEngagement}`}
          icon={<Eye className="h-5 w-5" />}
        />
      </div>

      {/* Secondary Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <Card className="p-4">
          <p className="text-xs text-theme-muted">{tr('Bugungi tushum', 'Выручка сегодня')}</p>
          <p className="mt-1 text-base font-bold text-theme-primary">
            {formatUZS(data.metrics.todayRevenueUzs, locale)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-theme-muted">{tr('Do‘kon tashriflari', 'Визиты магазина')}</p>
          <p className="mt-1 text-base font-bold text-theme-primary">{data.store.profileVisits}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-theme-muted">{tr('Mahsulot / Postlar', 'Товары / Посты')}</p>
          <p className="mt-1 text-base font-bold text-theme-primary">
            {data.metrics.totalProducts} / {data.metrics.totalPosts}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-theme-muted">{tr('Layk / Saqlash', 'Лайки / Сохран.')}</p>
          <p className="mt-1 text-base font-bold text-theme-primary">
            {data.metrics.likesCount} / {data.metrics.totalSaves}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-theme-muted">{tr('Bekor qilinganlar', 'Отменённые')}</p>
          <p className="mt-1 text-base font-bold text-theme-primary">{data.metrics.cancelledOrders}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-theme-muted">{tr('Do‘kon reytingi', 'Рейтинг')}</p>
          <p className="mt-1 text-base font-bold text-theme-primary">
            ★ {data.store.ratingAvg.toFixed(1)}
          </p>
        </Card>
      </div>

      {/* Revenue Chart + Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <Card className="p-5 lg:col-span-2">
          <h2 className="text-base font-semibold text-theme-primary mb-4">
            {tr('7 kunlik tushum dinamikasi', 'Динамика выручки за 7 дней')}
          </h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.revenueSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(185,167,125,0.22)" />
                <XAxis dataKey="date" tick={{ fontSize: 12, fill: chartColor }} />
                <YAxis tick={{ fontSize: 12, fill: chartColor }} />
                <Tooltip
                  formatter={(value: unknown, name: unknown) => [
                    name === 'revenueUzs' ? formatUZS(Number(value || 0), locale) : Number(value || 0),
                    name === 'revenueUzs' ? tr('Tushum', 'Выручка') : tr('Buyurtmalar', 'Заказы'),
                  ]}
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid rgba(185,167,125,0.35)',
                    backgroundColor: resolved === 'dark' ? '#17231D' : '#FFFFFF',
                    color: resolved === 'dark' ? '#F3EFE4' : '#263C32',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="revenueUzs"
                  stroke={chartColor}
                  fill={chartColor}
                  fillOpacity={0.18}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5 space-y-4">
          <h2 className="text-base font-semibold text-theme-primary flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-500" />
            <span>{tr('Kam qolgan tovarlar', 'Малый остаток на складе')}</span>
          </h2>
          {data.lowStockAlerts.length === 0 ? (
            <p className="text-sm text-theme-muted">{tr('Barcha mahsulotlar zaxirasi yetarli.', 'Запас всех товаров в норме.')}</p>
          ) : (
            <div className="space-y-2">
              {data.lowStockAlerts.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between rounded-xl border border-theme bg-theme-muted/50 px-3 py-2 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-theme-primary truncate">{item.product.title}</p>
                    <p className="text-xs text-theme-muted">{item.product.sku || tr('SKU yo‘q', 'Без SKU')}</p>
                  </div>
                  <Badge tone="amber">{item.quantityAvailable} {tr('ta qoldi', 'ост.')}</Badge>
                </div>
              ))}
            </div>
          )}

          <div className="border-t border-theme pt-4">
            <h3 className="text-sm font-semibold text-theme-primary mb-2 flex items-center gap-2">
              <Package className="h-4 w-4" />
              <span>{tr('So‘nggi buyurtmalar', 'Последние заказы')}</span>
            </h3>
            {data.recentOrders.length === 0 ? (
              <p className="text-xs text-theme-muted">{tr('Hozircha buyurtmalar yo‘q.', 'Заказов пока нет.')}</p>
            ) : (
              <div className="space-y-2">
                {data.recentOrders.map((o) => (
                  <div key={o.id} className="flex items-center justify-between text-xs">
                    <span className="font-medium text-theme-primary">
                      #{o.orderNumber} · {o.customer.fullName}
                    </span>
                    <span className="font-semibold text-theme-accent">
                      {formatUZS(o.totalUzs, locale)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* Store Followers List Modal */}
      <Modal
        open={followersOpen}
        onClose={() => setFollowersOpen(false)}
        title={`${tr("Do'kon obunachilari", 'Подписчики магазина')} (${followers.length})`}
      >
        {followersLoading ? (
          <Spinner label={t('common.loading')} />
        ) : followers.length === 0 ? (
          <p className="py-8 text-center text-sm text-theme-muted">
            {tr("Hali do'koningizga obuna bo'lganlar yo'q.", 'На ваш магазин пока никто не подписан.')}
          </p>
        ) : (
          <div className="divide-y divide-neutral-200/30">
            {followers.map((f) => (
              <div key={f.user.id} className="py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full btn-theme-primary text-xs font-bold">
                    {f.user.fullName.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-theme-primary truncate">
                      {f.user.fullName}
                    </p>
                    <p className="text-xs text-theme-muted">@{f.user.username}</p>
                  </div>
                </div>
                <span className="text-xs text-theme-muted shrink-0">
                  {formatDateTime(f.followedAt, locale)}
                </span>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}
