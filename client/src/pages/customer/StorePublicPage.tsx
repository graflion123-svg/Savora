import { useEffect, useRef, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  MapPin,
  Clock,
  Truck,
  Share2,
  MessageCircle,
  Star,
  Video,
  ShoppingBag,
} from 'lucide-react';
import { api, getApiErrorMessage } from '../../lib/api';
import { formatCompactNumber, formatUZS } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../i18n/I18nContext';
import { useToast } from '../../context/ToastContext';
import { ProductDetailModal } from '../../components/feed/ProductDetailModal';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Spinner,
  VerifiedBadge,
} from '../../components/ui/Primitives';

interface StoreDetailDTO {
  id: string;
  name: string;
  username: string;
  description: string | null;
  region: string;
  address: string | null;
  deliveryInfo: string | null;
  workingHours: string | null;
  isVerified: boolean;
  isFollowing: boolean;
  ratingAvg: number;
  ratingCount: number;
  followerCount: number;
  videos: {
    id: string;
    videoUrl: string;
    viewCount: number;
    product: { id: string; title: string; priceUzs: number; discountUzs: number | null } | null;
    post: { id: string; caption: string | null; likeCount: number; commentCount: number } | null;
  }[];
  products: {
    id: string;
    title: string;
    priceUzs: number;
    discountUzs: number | null;
    status: string;
    ratingAvg: number;
    images: { url: string }[];
    inventory: { quantityAvailable: number } | null;
  }[];
}

export function StorePublicPage() {
  const { username } = useParams<{ username: string }>();
  const { isAuthenticated } = useAuth();
  const { locale, t, tr } = useI18n();
  const { showToast } = useToast();

  const [store, setStore] = useState<StoreDetailDTO | null>(null);
  const [tab, setTab] = useState<'VIDEOS' | 'PRODUCTS'>('PRODUCTS');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const viewedPostIds = useRef<Set<string>>(new Set());

  const trackVideoView = (postId?: string) => {
    if (!postId || viewedPostIds.current.has(postId)) return;
    viewedPostIds.current.add(postId);
    void api.post(`/social/posts/${postId}/view`).catch(() => {});
  };

  const loadStore = async () => {
    if (!username) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.get(`/catalog/stores/${username}`);
      setStore(res.data.data);
    } catch (err) {
      setError(getApiErrorMessage(err, tr('Do‘kon topilmadi', 'Магазин не найден')));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadStore();
  }, [username]);

  const handleFollow = async () => {
    if (!store) return;
    if (!isAuthenticated) {
      showToast(tr('Obuna bo‘lish uchun tizimga kiring', 'Войдите, чтобы подписаться'), 'info');
      return;
    }
    try {
      const res = await api.post(`/social/stores/${store.id}/follow`);
      setStore({
        ...store,
        isFollowing: res.data.data.following,
        followerCount: res.data.data.followerCount,
      });
    } catch (err) {
      showToast(getApiErrorMessage(err, tr('Obunani yangilab bo‘lmadi', 'Не удалось обновить подписку')), 'error');
    }
  };

  const handleShare = async () => {
    const url = window.location.href;
    await navigator.clipboard?.writeText(url);
    showToast(tr('Do‘kon havolasi nusxalandi', 'Ссылка на магазин скопирована'), 'success');
  };

  if (loading) return <Spinner label={t('common.loading')} />;
  if (error || !store) return <ErrorBanner message={error || tr('Do‘kon topilmadi', 'Магазин не найден')} onRetry={() => void loadStore()} />;

  return (
    <div className="space-y-6">
      {/* Store Header */}
      <Card className="overflow-hidden">
        <div className="h-32 sm:h-44 bg-[#263C32] dark:bg-[#1E2E26]" />
        <div className="px-5 pb-6 sm:px-7">
          <div className="-mt-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="flex items-end gap-4">
              <div className="flex h-20 w-20 items-center justify-center rounded-2xl border-4 border-[var(--bg-surface)] btn-theme-primary text-2xl font-bold shadow-md">
                {store.name.charAt(0)}
              </div>
              <div className="pt-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-xl sm:text-2xl font-bold text-charcoal-950">{store.name}</h1>
                  {store.isVerified && <VerifiedBadge />}
                </div>
                <p className="text-sm text-neutral-500">@{store.username}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant={store.isFollowing ? 'secondary' : 'primary'}
                onClick={() => void handleFollow()}
              >
                {store.isFollowing ? t('common.following') : t('common.follow')}
              </Button>
              <Link to={`/chats?store=${store.username}`}>
                <Button size="sm" variant="secondary">
                  <MessageCircle className="h-4 w-4" />
                  {tr('Xabar', 'Написать')}
                </Button>
              </Link>
              <Button size="sm" variant="secondary" onClick={() => void handleShare()} aria-label={tr('Ulashish', 'Поделиться')}>
                <Share2 className="h-4 w-4" />
              </Button>
            </div>
          </div>

          <p className="mt-4 text-sm text-charcoal-800 max-w-3xl">
            {store.description || tr('Savoradagi rasmiy do‘kon', 'Официальный магазин на Savora')}
          </p>

          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-neutral-600">
            <span className="font-semibold text-charcoal-950">
              {formatCompactNumber(store.followerCount)} {t('common.followers')}
            </span>
            <span className="inline-flex items-center gap-1 font-semibold text-charcoal-950">
              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
              {store.ratingAvg.toFixed(1)} ({store.ratingCount} {tr('sharh', 'отзывов')})
            </span>
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5" />
              {store.address || store.region}
            </span>
            {store.workingHours && (
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" />
                {store.workingHours}
              </span>
            )}
            {store.deliveryInfo && (
              <span className="inline-flex items-center gap-1">
                <Truck className="h-3.5 w-3.5" />
                {store.deliveryInfo}
              </span>
            )}
          </div>
        </div>
      </Card>

      {/* Exact 2 Secondary Navigation Tabs: Videos & Products */}
      <div className="flex border-b border-neutral-200 gap-2" role="tablist" aria-label="Store content">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'VIDEOS'}
          onClick={() => setTab('VIDEOS')}
          className={`inline-flex items-center gap-2 px-4 py-3 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
            tab === 'VIDEOS'
              ? 'border-charcoal-950 text-charcoal-950'
              : 'border-transparent text-neutral-500 hover:text-charcoal-950'
          }`}
        >
          <Video className="h-4 w-4" />
          <span>{t('common.videos')} ({store.videos.length})</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === 'PRODUCTS'}
          onClick={() => setTab('PRODUCTS')}
          className={`inline-flex items-center gap-2 px-4 py-3 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
            tab === 'PRODUCTS'
              ? 'border-charcoal-950 text-charcoal-950'
              : 'border-transparent text-neutral-500 hover:text-charcoal-950'
          }`}
        >
          <ShoppingBag className="h-4 w-4" />
          <span>{t('common.products')} ({store.products.length})</span>
        </button>
      </div>

      {/* Tab Content */}
      {tab === 'VIDEOS' ? (
        store.videos.length === 0 ? (
          <EmptyState
            icon={<Video className="h-6 w-6" />}
            title={tr('Hozircha videolar yuklanmagan', 'Видео пока не загружены')}
            description={tr(
              'Kontent studiyada joylangan vertikal mahsulot videolari shu yerda ko‘rinadi.',
              'Вертикальные видео товаров из Контент-студии появятся здесь.',
            )}
          />
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {store.videos.map((v) => (
              <Card key={v.id} className="aspect-[9/16] bg-black text-white overflow-hidden relative">
                <video
                  src={v.videoUrl}
                  controls
                  playsInline
                  preload="metadata"
                  onPlay={() => trackVideoView(v.post?.id)}
                  width={360}
                  height={640}
                  className="h-full w-full object-cover"
                />
                {v.product && (
                  <button
                    type="button"
                    onClick={() => setSelectedProductId(v.product!.id)}
                    className="absolute bottom-12 inset-x-2 rounded-lg bg-white/95 px-2.5 py-1.5 text-left text-xs text-[#263C32] font-semibold shadow cursor-pointer"
                  >
                    <p className="truncate">{v.product.title}</p>
                    <p className="text-[#263C32] font-bold">
                      {formatUZS(v.product.discountUzs ?? v.product.priceUzs, locale)}
                    </p>
                  </button>
                )}
              </Card>
            ))}
          </div>
        )
      ) : store.products.length === 0 ? (
        <EmptyState
          icon={<ShoppingBag className="h-6 w-6" />}
          title={tr('Hozircha mahsulotlar qo‘shilmagan', 'Товары пока не добавлены')}
          description={tr('Ushbu do‘kon qo‘shgan mahsulotlar shu yerda ko‘rinadi.', 'Товары, добавленные этим магазином, появятся здесь.')}
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {store.products.map((product) => (
            <button
              key={product.id}
              type="button"
              onClick={() => setSelectedProductId(product.id)}
              className="text-left cursor-pointer"
            >
              <Card className="p-4 h-full flex flex-col justify-between gap-3 hover:border-theme transition-colors">
                <div>
                  <div className="h-40 rounded-xl bg-theme-muted overflow-hidden flex items-center justify-center text-theme-muted mb-3">
                    {product.images[0]?.url ? (
                      <img
                        src={product.images[0].url}
                        alt={product.title}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <ShoppingBag className="h-8 w-8" />
                    )}
                  </div>
                  <h2 className="font-semibold text-sm text-charcoal-950 line-clamp-2">
                    {product.title}
                  </h2>
                  <div className="mt-2 flex items-center gap-2">
                    <Badge tone={product.status === 'ACTIVE' ? 'emerald' : 'red'}>
                      {product.status === 'ACTIVE'
                        ? `${tr('Sotuvda', 'В наличии')} (${product.inventory?.quantityAvailable ?? 0})`
                        : tr('Tugagan', 'Нет в наличии')}
                    </Badge>
                  </div>
                </div>

                <div className="border-t border-neutral-100 pt-3 flex items-baseline justify-between">
                  <div>
                    <p className="font-bold text-sm text-charcoal-950">
                      {formatUZS(product.discountUzs ?? product.priceUzs, locale)}
                    </p>
                    {product.discountUzs && (
                      <p className="text-xs text-neutral-400 line-through">
                        {formatUZS(product.priceUzs, locale)}
                      </p>
                    )}
                  </div>
                  <span className="text-xs text-neutral-500">★ {product.ratingAvg.toFixed(1)}</span>
                </div>
              </Card>
            </button>
          ))}
        </div>
      )}

      <ProductDetailModal
        productId={selectedProductId}
        open={Boolean(selectedProductId)}
        onClose={() => setSelectedProductId(null)}
      />
    </div>
  );
}
