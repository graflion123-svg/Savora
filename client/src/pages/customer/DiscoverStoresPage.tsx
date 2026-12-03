import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, Star, MapPin, Store } from 'lucide-react';
import { api, getApiErrorMessage } from '../../lib/api';
import { formatCompactNumber } from '../../lib/format';
import { useI18n } from '../../i18n/I18nContext';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Spinner,
  VerifiedBadge,
} from '../../components/ui/Primitives';

interface CategoryDTO {
  id: string;
  slug: string;
  nameEn: string;
  nameUz: string;
  nameRu: string;
}

interface StoreCardDTO {
  id: string;
  name: string;
  username: string;
  logoUrl: string | null;
  description: string | null;
  region: string;
  isVerified: boolean;
  isFeatured: boolean;
  ratingAvg: number;
  ratingCount: number;
  followerCount: number;
  _count: { products: number; videos: number };
}

export function DiscoverStoresPage() {
  const { locale, t, tr } = useI18n();
  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [stores, setStores] = useState<StoreCardDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [sort, setSort] = useState<'popular' | 'newest' | 'rating'>('popular');

  const fetchStores = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [catRes, storeRes] = await Promise.all([
        api.get('/catalog/categories'),
        api.get('/catalog/stores', {
          params: {
            ...(q ? { q } : {}),
            ...(category ? { category } : {}),
            ...(verifiedOnly ? { verifiedOnly: true } : {}),
            sort,
          },
        }),
      ]);
      setCategories(catRes.data.data);
      setStores(storeRes.data.data.items);
    } catch (err) {
      setError(getApiErrorMessage(err, tr('Do‘konlarni yuklab bo‘lmadi', 'Не удалось загрузить магазины')));
    } finally {
      setLoading(false);
    }
  }, [q, category, verifiedOnly, sort]);

  useEffect(() => {
    void fetchStores();
  }, [fetchStores]);

  const getCatLabel = (c: CategoryDTO) => (locale === 'ru' ? c.nameRu : c.nameUz);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void fetchStores();
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-charcoal-950">{t('nav.stores')}</h1>
        <p className="mt-1 text-sm text-neutral-500">
          {tr(
            'O‘zbekiston bo‘ylab tasdiqlangan do‘konlarni nomi, mahsuloti, toifasi yoki reytingi bo‘yicha qidiring.',
            'Ищите проверенные магазины по всему Узбекистану по названию, товару, категории или рейтингу.',
          )}
        </p>
      </div>

      {/* Search & Filter Bar */}
      <Card className="p-4">
        <search>
          <form onSubmit={handleSearchSubmit} className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-5 relative">
              <label htmlFor="store-search" className="visually-hidden">
                {tr('Do‘kon yoki mahsulot qidirish', 'Поиск магазина или товара')}
              </label>
              <Search
                className="h-4 w-4 text-theme-muted pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                id="store-search"
                type="search"
                placeholder={tr('Do‘kon yoki mahsulot qidirish...', 'Поиск продавца или товара...')}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                className="w-full min-h-11 rounded-xl border border-theme bg-theme-canvas/55 text-theme-primary placeholder:text-theme-muted pl-10 pr-3 text-sm focus:outline-none"
              />
            </div>

            <div className="md:col-span-3">
              <label htmlFor="store-category" className="visually-hidden">
                {tr('Toifa', 'Категория')}
              </label>
              <select
                id="store-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full min-h-11 rounded-xl border border-theme bg-theme-canvas/55 text-theme-primary px-3 text-sm"
              >
                <option value="">{tr('Barcha toifalar', 'Все категории')}</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.slug}>
                    {getCatLabel(c)}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label htmlFor="store-sort" className="visually-hidden">
                {tr('Saralash', 'Сортировка')}
              </label>
              <select
                id="store-sort"
                value={sort}
                onChange={(e) => setSort(e.target.value as 'popular' | 'newest' | 'rating')}
                className="w-full min-h-11 rounded-xl border border-theme bg-theme-canvas/55 text-theme-primary px-3 text-sm"
              >
                <option value="popular">{tr('Ommabop', 'Популярные')}</option>
                <option value="rating">{tr('Yuqori reyting', 'Высокий рейтинг')}</option>
                <option value="newest">{tr('Yangilari', 'Новые')}</option>
              </select>
            </div>

            <div className="md:col-span-2 flex items-center justify-between md:justify-end gap-2">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-theme-primary cursor-pointer">
                <input
                  type="checkbox"
                  checked={verifiedOnly}
                  onChange={(e) => setVerifiedOnly(e.target.checked)}
                  className="h-4 w-4 accent-emerald-600 rounded"
                />
                <span>{t('common.verified')}</span>
              </label>
              <Button type="submit" size="sm">
                {t('common.search')}
              </Button>
            </div>
          </form>
        </search>
      </Card>

      {loading && <Spinner label={t('common.loading')} />}
      {error && <ErrorBanner message={error} onRetry={() => void fetchStores()} />}

      {!loading && !error && stores.length === 0 && (
        <EmptyState
          icon={<Store className="h-6 w-6" />}
          title={tr('Mos do‘konlar topilmadi', 'Подходящие магазины не найдены')}
          description={tr('Qidiruv so‘zi yoki toifa filtrlarini tozalab ko‘ring.', 'Попробуйте очистить фильтры поиска или категории.')}
          action={
            <Button
              variant="secondary"
              onClick={() => {
                setQ('');
                setCategory('');
                setVerifiedOnly(false);
              }}
            >
              {tr('Filtrlarni tozalash', 'Сбросить фильтры')}
            </Button>
          }
        />
      )}

      {!loading && !error && stores.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {stores.map((store) => (
            <Card key={store.id} className="p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl btn-theme-primary font-bold text-base">
                      {store.name.charAt(0)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h2 className="font-semibold text-charcoal-950 truncate">{store.name}</h2>
                        {store.isVerified && <VerifiedBadge />}
                      </div>
                      <p className="text-xs text-neutral-500">@{store.username}</p>
                    </div>
                  </div>
                  {store.isFeatured && <Badge tone="charcoal">{tr('Tavsiya', 'Топ')}</Badge>}
                </div>

                <p className="mt-3 text-sm text-neutral-600 line-clamp-2">
                  {store.description || tr('Savora platformasidagi tasdiqlangan do‘kon', 'Проверенный магазин на Savora')}
                </p>

                <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-neutral-500">
                  <span className="inline-flex items-center gap-1 text-charcoal-900 font-medium">
                    <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                    {store.ratingAvg.toFixed(1)} ({store.ratingCount})
                  </span>
                  <span>
                    {formatCompactNumber(store.followerCount)} {t('common.followers').toLowerCase()}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" />
                    {store.region}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-theme pt-3">
                <span className="text-xs text-neutral-500">
                  {store._count.products} {t('common.products').toLowerCase()} · {store._count.videos}{' '}
                  {t('common.videos').toLowerCase()}
                </span>
                <Link to={`/store/${store.username}`}>
                  <Button size="sm">{t('common.visitStore')}</Button>
                </Link>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
