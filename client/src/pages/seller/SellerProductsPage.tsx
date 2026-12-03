import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Package,
  Plus,
  Trash2,
  Edit3,
  ImagePlus,
  Video,
  X,
} from 'lucide-react';
import { api, getApiErrorMessage } from '../../lib/api';
import { formatUZS } from '../../lib/format';
import { useI18n } from '../../i18n/I18nContext';
import { useToast } from '../../context/ToastContext';
import { Modal } from '../../components/ui/Modal';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Spinner,
} from '../../components/ui/Primitives';

interface CategoryItem {
  id: string;
  slug: string;
  nameEn: string;
  nameUz: string;
  nameRu: string;
}

interface VariantDraft {
  name: string;
  size: string;
  color: string;
  stockQty: string;
  priceUzs: string;
}

interface SellerProduct {
  id: string;
  title: string;
  description: string;
  brand: string | null;
  sku: string | null;
  priceUzs: number;
  discountUzs: number | null;
  status: 'ACTIVE' | 'DRAFT' | 'OUT_OF_STOCK';
  isFeatured: boolean;
  categoryId: string;
  category: CategoryItem;
  images: { id: string; url: string }[];
  videos: { id: string; videoUrl: string }[];
  variants: { id: string; name: string; size: string | null; color: string | null; stockQty: number; priceUzs: number | null }[];
  inventory: { quantityAvailable: number; lowStockThreshold: number } | null;
}

export function SellerProductsPage() {
  const { locale, t, tr } = useI18n();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [items, setItems] = useState<SellerProduct[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  // Simple essential fields
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priceUzs, setPriceUzs] = useState('');
  const [discountUzs, setDiscountUzs] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [stockQty, setStockQty] = useState('10');
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [videoUrl, setVideoUrl] = useState('');

  // Optional advanced fields
  const [brand, setBrand] = useState('');
  const [sku, setSku] = useState('');
  const [status, setStatus] = useState<'ACTIVE' | 'DRAFT'>('ACTIVE');
  const [isFeatured, setIsFeatured] = useState(false);
  const [variants, setVariants] = useState<VariantDraft[]>([]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [prodRes, catRes] = await Promise.all([
        api.get('/seller/products'),
        api.get('/catalog/categories'),
      ]);
      setItems(prodRes.data.data);
      const cats = catRes.data.data as CategoryItem[];
      setCategories(cats);
      if (cats.length > 0 && !categoryId) {
        setCategoryId(cats[0].id);
      }
    } catch (err) {
      setError(getApiErrorMessage(err, tr('Mahsulotlarni yuklab bo‘lmadi', 'Не удалось загрузить товары')));
    } finally {
      setLoading(false);
    }
  }, [categoryId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setDescription('');
    setPriceUzs('');
    setDiscountUzs('');
    setStockQty('10');
    setImageUrls([]);
    setVideoUrl('');
    setBrand('');
    setSku('');
    setStatus('ACTIVE');
    setIsFeatured(false);
    setVariants([]);
    if (categories[0]) setCategoryId(categories[0].id);
  };

  useEffect(() => {
    if (searchParams.get('new') === '1' && !loading && !error) {
      resetForm();
      setModalOpen(true);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, loading, error, setSearchParams]);

  const openCreate = () => {
    resetForm();
    setModalOpen(true);
  };

  const openEdit = (p: SellerProduct) => {
    setEditingId(p.id);
    setTitle(p.title);
    setDescription(p.description);
    setPriceUzs(String(p.priceUzs));
    setDiscountUzs(p.discountUzs ? String(p.discountUzs) : '');
    setCategoryId(p.categoryId);
    setStockQty(String(p.inventory?.quantityAvailable ?? 0));
    setImageUrls(p.images.map((i) => i.url));
    setVideoUrl(p.videos[0]?.videoUrl ?? '');
    setBrand(p.brand ?? '');
    setSku(p.sku ?? '');
    setStatus(p.status === 'DRAFT' ? 'DRAFT' : 'ACTIVE');
    setIsFeatured(p.isFeatured);
    setVariants(
      p.variants.map((v) => ({
        name: v.name,
        size: v.size ?? '',
        color: v.color ?? '',
        stockQty: String(v.stockQty),
        priceUzs: v.priceUzs ? String(v.priceUzs) : '',
      })),
    );
    setModalOpen(true);
  };

  const handleUploadMedia = async (files: FileList | null, target: 'IMAGES' | 'VIDEO') => {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      const formData = new FormData();
      Array.from(files).forEach((f) => formData.append('files', f));
      const res = await api.post('/media/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const uploaded = res.data.data as { url: string; kind: 'IMAGE' | 'VIDEO' }[];
      if (target === 'IMAGES') {
        const imgs = uploaded.filter((u) => u.kind === 'IMAGE').map((u) => u.url);
        setImageUrls((prev) => [...prev, ...imgs].slice(0, 10));
      } else {
        const vid = uploaded.find((u) => u.kind === 'VIDEO');
        if (vid) setVideoUrl(vid.url);
      }
      showToast(tr('Fayl yuklandi!', 'Файл загружен!'), 'success');
    } catch (err) {
      showToast(getApiErrorMessage(err, tr('Fayl yuklanmadi', 'Ошибка загрузки файла')), 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        title,
        description,
        priceUzs: Number(priceUzs),
        discountUzs: discountUzs ? Number(discountUzs) : null,
        categoryId,
        stockQty: Number(stockQty),
        imageUrls,
        videoUrl: videoUrl || null,
        brand: brand.trim() || null,
        sku: sku.trim() || null,
        status,
        isFeatured,
        variants: variants
          .filter((v) => v.name.trim())
          .map((v) => ({
            name: v.name.trim(),
            size: v.size.trim() || null,
            color: v.color.trim() || null,
            stockQty: Number(v.stockQty || 0),
            priceUzs: v.priceUzs ? Number(v.priceUzs) : null,
          })),
      };

      if (editingId) {
        await api.patch(`/seller/products/${editingId}`, payload);
        showToast(tr('Mahsulot yangilandi!', 'Товар обновлён!'), 'success');
      } else {
        await api.post('/seller/products', payload);
        showToast(tr('Mahsulot muvaffaqiyatli qo‘shildi!', 'Товар успешно добавлен!'), 'success');
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      showToast(getApiErrorMessage(err, tr('Mahsulot saqlanmadi', 'Не удалось сохранить товар')), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await api.delete(`/seller/products/${id}`);
      showToast(tr('Mahsulot o‘chirildi', 'Товар удалён'), 'success');
      await loadData();
    } catch (err) {
      showToast(getApiErrorMessage(err, tr('Mahsulotni o‘chirib bo‘lmadi', 'Не удалось удалить товар')), 'error');
    }
  };

  const getCatName = (c: CategoryItem) => (locale === 'ru' ? c.nameRu : c.nameUz);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-charcoal-950">{t('seller.nav.products')}</h1>
          <p className="text-sm text-neutral-500">
            {tr(
              "Rasmlar, narx (UZS), chegirma va variantlar bilan mahsulotlaringizni oson qo'shing.",
              'Удобно добавляйте товары с фото, ценой, скидками и вариантами.',
            )}
          </p>
        </div>

        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" />
          {t('seller.quickAddProduct')}
        </Button>
      </div>

      {loading && <Spinner label={t('common.loading')} />}
      {error && <ErrorBanner message={error} onRetry={() => void loadData()} />}

      {!loading && !error && items.length === 0 && (
        <EmptyState
          icon={<Package className="h-6 w-6" />}
          title={tr("Hali mahsulot qo'shilmagan", 'Товары пока не добавлены')}
          description={tr(
            "Birinchi mahsulotingizni qo'shing — keyin uni Reels videolaringizga biriktirishingiz mumkin.",
            'Добавьте первый товар — затем сможете прикреплять его к Reels и постам.',
          )}
          action={
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" />
              {t('seller.quickAddProduct')}
            </Button>
          }
        />
      )}

      {!loading && !error && items.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map((p) => (
            <Card key={p.id} className="overflow-hidden flex flex-col justify-between">
              <div>
                <div className="h-44 bg-theme-muted relative overflow-hidden flex items-center justify-center text-theme-muted">
                  {p.images[0]?.url ? (
                    <img
                      src={p.images[0].url}
                      alt={p.title}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <Package className="h-10 w-10" />
                  )}
                  <div className="absolute top-2.5 right-2.5 flex gap-1.5">
                    <Badge tone={p.status === 'ACTIVE' ? 'emerald' : p.status === 'DRAFT' ? 'neutral' : 'red'}>
                      {p.status}
                    </Badge>
                  </div>
                </div>
                <div className="p-4 space-y-2">
                  <h2 className="font-semibold text-charcoal-950 line-clamp-1">{p.title}</h2>
                  <p className="text-xs text-neutral-500">
                    {getCatName(p.category)} · {tr('Qoldiq', 'Остаток')}: {p.inventory?.quantityAvailable ?? 0} {tr('dona', 'шт.')}
                  </p>
                  <div className="flex items-baseline gap-2">
                    <span className="text-base font-bold text-charcoal-950">
                      {formatUZS(p.discountUzs ?? p.priceUzs, locale)}
                    </span>
                    {p.discountUzs && (
                      <span className="text-xs text-neutral-400 line-through">
                        {formatUZS(p.priceUzs, locale)}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-theme px-4 py-3">
                <Button size="sm" variant="secondary" onClick={() => openEdit(p)}>
                  <Edit3 className="h-3.5 w-3.5" />
                  {t('common.edit')}
                </Button>
                <Button size="sm" variant="danger" onClick={() => void handleDelete(p.id)}>
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Simple & Clear Add / Edit Product Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? tr('Mahsulotni tahrirlash', 'Редактировать товар') : tr('Yangi mahsulot qo‘shish', 'Добавить новый товар')}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* 1. Images */}
          <div>
            <label className="block text-sm font-medium text-charcoal-900 mb-1.5">
              {tr('1. Mahsulot rasmlari (bir nechta tanlash mumkin)', '1. Фото товара (можно выбрать несколько)')}
            </label>
            <div className="flex flex-wrap gap-2">
              {imageUrls.map((url, idx) => (
                <div key={url} className="relative h-16 w-16 rounded-xl overflow-hidden border border-theme">
                  <img src={url} alt="" className="h-full w-full object-cover" />
                  <button
                    type="button"
                    aria-label={tr('Rasmni olib tashlash', 'Удалить фото')}
                    onClick={() => setImageUrls((prev) => prev.filter((_, i) => i !== idx))}
                    className="absolute top-0.5 right-0.5 rounded-full bg-black/70 p-0.5 text-white cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
              <label className="flex h-16 w-20 flex-col items-center justify-center rounded-xl border border-dashed border-theme bg-theme-muted/50 text-xs text-theme-primary hover:bg-theme-muted cursor-pointer">
                <ImagePlus className="h-4 w-4 mb-0.5" />
                <span>{uploading ? '...' : tr('Rasm', 'Фото')}</span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  disabled={uploading}
                  onChange={(e) => void handleUploadMedia(e.target.files, 'IMAGES')}
                  className="visually-hidden"
                />
              </label>
            </div>
          </div>

          {/* 2. Title */}
          <div>
            <label htmlFor="prod-title" className="block text-sm font-medium text-charcoal-900 mb-1">
              {tr('2. Mahsulot nomi *', '2. Название товара *')}
            </label>
            <input
              id="prod-title"
              type="text"
              required
              minLength={2}
              placeholder={tr("Masalan: Yozgi paxta ko'ylak", 'Например: Летнее хлопковое платье')}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full min-h-11 rounded-xl border border-theme bg-theme-surface text-theme-primary px-3.5"
            />
          </div>

          {/* 3. Price & Discount */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="prod-price" className="block text-sm font-medium text-charcoal-900 mb-1">
                {tr('3. Narxi (so‘m) *', '3. Цена (сум) *')}
              </label>
              <input
                id="prod-price"
                type="number"
                required
                min={100}
                placeholder="250000"
                value={priceUzs}
                onChange={(e) => setPriceUzs(e.target.value)}
                className="w-full min-h-11 rounded-xl border border-theme bg-theme-surface text-theme-primary px-3.5"
              />
            </div>

            <div>
              <label htmlFor="prod-discount" className="block text-sm font-medium text-charcoal-900 mb-1">
                {tr('Chegirma narxi (ixtiyoriy)', 'Цена со скидкой (необяз.)')}
              </label>
              <input
                id="prod-discount"
                type="number"
                min={100}
                placeholder="199000"
                value={discountUzs}
                onChange={(e) => setDiscountUzs(e.target.value)}
                className="w-full min-h-11 rounded-xl border border-theme bg-theme-surface text-theme-primary px-3.5"
              />
            </div>
          </div>

          {/* 4. Category & Stock */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="prod-cat" className="block text-sm font-medium text-charcoal-900 mb-1">
                {tr('4. Kategoriya *', '4. Категория *')}
              </label>
              <select
                id="prod-cat"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full min-h-11 rounded-xl border border-theme bg-theme-surface text-theme-primary px-3"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {getCatName(c)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="prod-stock" className="block text-sm font-medium text-charcoal-900 mb-1">
                {tr('Soni (ombor) *', 'Количество (склад) *')}
              </label>
              <input
                id="prod-stock"
                type="number"
                min={0}
                required
                value={stockQty}
                onChange={(e) => setStockQty(e.target.value)}
                className="w-full min-h-11 rounded-xl border border-theme bg-theme-surface text-theme-primary px-3.5"
              />
            </div>
          </div>

          {/* 5. Description */}
          <div>
            <label htmlFor="prod-desc" className="block text-sm font-medium text-charcoal-900 mb-1">
              {tr('5. Qisqacha tavsif *', '5. Краткое описание *')}
            </label>
            <textarea
              id="prod-desc"
              rows={3}
              required
              minLength={2}
              placeholder={tr("Mato turi, o'lchamlari, Toshkent bo'ylab yetkazib berish...", 'Материал, размеры, доставка по Ташкенту...')}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-theme bg-theme-surface text-theme-primary p-3"
            />
          </div>

          {/* Optional Advanced Section */}
          <details className="rounded-xl border border-theme bg-theme-muted/40 p-3.5">
            <summary className="text-sm font-semibold text-charcoal-900 cursor-pointer">
              {tr("Qo'shimcha sozlamalar (Video, Brend, SKU, Variantlar)", 'Дополнительно (Видео, Бренд, SKU, Варианты)')}
            </summary>
            <div className="mt-3 space-y-3">
              <div>
                <label className="block text-xs font-medium text-theme-muted mb-1">
                  {tr('Mahsulot videosi (ixtiyoriy)', 'Видео товара (необязательно)')}
                </label>
                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 rounded-xl border border-theme bg-theme-surface text-theme-primary px-3 py-2 text-xs font-medium cursor-pointer">
                    <Video className="h-4 w-4" />
                    <span>{videoUrl ? tr('Videoni almashtirish', 'Заменить видео') : tr('Video yuklash', 'Загрузить видео')}</span>
                    <input
                      type="file"
                      accept="video/mp4,video/webm,video/quicktime"
                      disabled={uploading}
                      onChange={(e) => void handleUploadMedia(e.target.files, 'VIDEO')}
                      className="visually-hidden"
                    />
                  </label>
                  {videoUrl && <span className="text-xs text-emerald-600">{tr('Video yuklandi ✓', 'Видео загружено ✓')}</span>}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder={tr('Brend (masalan: Zara)', 'Бренд (напр.: Zara)')}
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  className="min-h-10 rounded-xl border border-theme bg-theme-surface text-theme-primary px-3 text-sm"
                />
                <input
                  type="text"
                  placeholder={tr('SKU kodi', 'Артикул (SKU)')}
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  className="min-h-10 rounded-xl border border-theme bg-theme-surface text-theme-primary px-3 text-sm"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-theme-muted">{tr("O'lcham / Rang variantlari", 'Варианты (размер / цвет)')}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setVariants((prev) => [
                        ...prev,
                        { name: '', size: '', color: '', stockQty: '5', priceUzs: '' },
                      ])
                    }
                    className="text-xs font-semibold text-theme-accent hover:underline cursor-pointer"
                  >
                    {tr("+ Variant qo'shish", '+ Добавить вариант')}
                  </button>
                </div>
                {variants.map((v, i) => (
                  <div key={i} className="grid grid-cols-4 gap-1.5">
                    <input
                      type="text"
                      placeholder={tr('Nomi', 'Название')}
                      value={v.name}
                      onChange={(e) =>
                        setVariants((prev) =>
                          prev.map((item, idx) => (idx === i ? { ...item, name: e.target.value } : item)),
                        )
                      }
                      className="rounded-lg border border-theme bg-theme-surface text-theme-primary px-2 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      placeholder={tr("O'lcham", 'Размер')}
                      value={v.size}
                      onChange={(e) =>
                        setVariants((prev) =>
                          prev.map((item, idx) => (idx === i ? { ...item, size: e.target.value } : item)),
                        )
                      }
                      className="rounded-lg border border-theme bg-theme-surface text-theme-primary px-2 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      placeholder={tr('Rang', 'Цвет')}
                      value={v.color}
                      onChange={(e) =>
                        setVariants((prev) =>
                          prev.map((item, idx) => (idx === i ? { ...item, color: e.target.value } : item)),
                        )
                      }
                      className="rounded-lg border border-theme bg-theme-surface text-theme-primary px-2 py-1.5 text-xs"
                    />
                    <input
                      type="number"
                      placeholder={tr('Soni', 'Кол-во')}
                      value={v.stockQty}
                      onChange={(e) =>
                        setVariants((prev) =>
                          prev.map((item, idx) => (idx === i ? { ...item, stockQty: e.target.value } : item)),
                        )
                      }
                      className="rounded-lg border border-theme bg-theme-surface text-theme-primary px-2 py-1.5 text-xs"
                    />
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between pt-1 text-xs">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isFeatured}
                    onChange={(e) => setIsFeatured(e.target.checked)}
                    className="accent-charcoal-950"
                  />
                  <span>{tr('Tavsiya etilgan', 'Рекомендуемый')}</span>
                </label>

                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as 'ACTIVE' | 'DRAFT')}
                  className="rounded-lg border border-theme bg-theme-surface text-theme-primary px-2.5 py-1"
                >
                  <option value="ACTIVE">{tr('Faol (Sotuvda)', 'Активен (в продаже)')}</option>
                  <option value="DRAFT">{tr('Qoralama', 'Черновик')}</option>
                </select>
              </div>
            </div>
          </details>

          <Button type="submit" loading={saving || uploading} className="w-full" size="lg">
            {editingId ? t('common.save') : tr('Mahsulotni joylash', 'Опубликовать товар')}
          </Button>
        </form>
      </Modal>
    </div>
  );
}
