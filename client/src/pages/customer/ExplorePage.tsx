import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Flame, Sparkles, Search, ShoppingBag } from 'lucide-react';
import { api, getApiErrorMessage } from '../../lib/api';
import { formatUZS } from '../../lib/format';
import { useI18n } from '../../i18n/I18nContext';
import { Button, Card, ErrorBanner, Spinner, VerifiedBadge } from '../../components/ui/Primitives';

interface ExplorePayload {
  categories: { id: string; slug: string; nameEn: string; nameUz: string; nameRu: string }[];
  trendingStores: {
    id: string;
    name: string;
    username: string;
    isVerified: boolean;
    ratingAvg: number;
    followerCount: number;
    region: string;
  }[];
  trendingProducts: {
    id: string;
    title: string;
    priceUzs: number;
    discountUzs: number | null;
    salesCount: number;
    store: { name: string; username: string; isVerified: boolean };
  }[];
}

export function ExplorePage() {
  const { locale, t, tr } = useI18n();
  const [data, setData] = useState<ExplorePayload | null>(null);
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadExplore = async (query = '') => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/catalog/explore', { params: query ? { q: query } : {} });
      setData(res.data.data);
    } catch (err) {
      setError(getApiErrorMessage(err, tr('Bo‘limni yuklab bo‘lmadi', 'Не удалось загрузить раздел')));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadExplore();
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-charcoal-950">{t('nav.explore')}</h1>
          <p className="mt-1 text-sm text-neutral-500">
            {tr(
              'Ommabop mahsulotlar, top toifalar va tez rivojlanayotgan do‘konlar.',
              'Популярные товары, категории и быстрорастущие магазины Узбекистана.',
            )}
          </p>
        </div>

        <search className="w-full sm:w-auto sm:min-w-80">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void loadExplore(q);
            }}
            className="flex items-center gap-2"
          >
            <div className="relative flex-1">
              <Search
                className="h-4 w-4 text-theme-muted pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="search"
                placeholder={tr('Mahsulot yoki toifa qidirish...', 'Поиск товаров и трендов...')}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                className="w-full min-h-11 rounded-xl border border-theme bg-theme-surface text-theme-primary placeholder:text-theme-muted pl-10 pr-3 text-sm focus:outline-none"
              />
            </div>
            <Button type="submit" size="sm">
              {t('common.search')}
            </Button>
          </form>
        </search>
      </div>

      {loading && <Spinner label={t('common.loading')} />}
      {error && <ErrorBanner message={error} onRetry={() => void loadExplore(q)} />}

      {!loading && !error && data && (
        <>
          {/* Trending Categories */}
          <section className="space-y-3">
            <h2 className="text-base font-semibold text-charcoal-950 flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-emerald-600" />
              <span>{tr('Ommabop toifalar', 'Популярные категории')}</span>
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {data.categories.map((cat) => (
                <Link
                  key={cat.id}
                  to={`/stores?category=${cat.slug}`}
                  className="rounded-2xl border border-theme bg-theme-surface px-4 py-3 text-sm font-medium text-theme-primary hover:bg-theme-muted transition-colors"
                >
                  {locale === 'ru' ? cat.nameRu : cat.nameUz}
                </Link>
              ))}
            </div>
          </section>

          {/* Trending Products */}
          <section className="space-y-3">
            <h2 className="text-base font-semibold text-charcoal-950 flex items-center gap-2">
              <Flame className="h-4 w-4 text-amber-500" />
              <span>{tr('Ommabop mahsulotlar', 'Популярные товары')}</span>
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {data.trendingProducts.map((product) => (
                <Card key={product.id} className="p-4 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex h-32 items-center justify-center rounded-xl bg-theme-muted text-theme-muted mb-3">
                      <ShoppingBag className="h-8 w-8" />
                    </div>
                    <h3 className="font-semibold text-sm text-charcoal-950 line-clamp-2">
                      {product.title}
                    </h3>
                    <Link
                      to={`/store/${product.store.username}`}
                      className="mt-1 inline-flex items-center gap-1 text-xs text-neutral-500 hover:text-charcoal-950"
                    >
                      <span>{product.store.name}</span>
                      {product.store.isVerified && <VerifiedBadge />}
                    </Link>
                  </div>
                  <div className="flex items-baseline justify-between border-t border-theme pt-3">
                    <span className="font-bold text-sm text-theme-primary">
                      {formatUZS(product.discountUzs ?? product.priceUzs, locale)}
                    </span>
                    <span className="text-xs text-theme-muted">
                      {product.salesCount} {tr('ta sotilgan', 'продано')}
                    </span>
                  </div>
                </Card>
              ))}
            </div>
          </section>

          {/* Recommended Stores */}
          <section className="space-y-3">
            <h2 className="text-base font-semibold text-theme-primary">
              {tr('Tavsiya etilgan do‘konlar', 'Рекомендуемые магазины')}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {data.trendingStores.map((store) => (
                <Link key={store.id} to={`/store/${store.username}`}>
                  <Card className="p-4 hover:bg-theme-muted/35 transition-colors flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl btn-theme-primary font-semibold">
                        {store.name.charAt(0)}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-sm truncate">{store.name}</span>
                          {store.isVerified && <VerifiedBadge />}
                        </div>
                        <p className="text-xs text-neutral-500">
                          @{store.username} · {store.region}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-emerald-700 shrink-0">
                      ★ {store.ratingAvg.toFixed(1)}
                    </span>
                  </Card>
                </Link>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
