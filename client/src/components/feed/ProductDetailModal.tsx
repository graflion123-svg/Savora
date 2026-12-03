import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bookmark, MessageCircle, ShoppingBag, Truck, Star } from 'lucide-react';
import { api, getApiErrorMessage } from '../../lib/api';
import { formatUZS } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useI18n } from '../../i18n/I18nContext';
import { Modal } from '../ui/Modal';
import { MediaCarousel } from './MediaCarousel';
import { Badge, Button, Spinner, VerifiedBadge } from '../ui/Primitives';

interface ProductDetail {
  id: string;
  title: string;
  description: string;
  priceUzs: number;
  discountUzs: number | null;
  brand: string | null;
  status: string;
  ratingAvg: number;
  ratingCount: number;
  isFavorite: boolean;
  images: { id: string; url: string }[];
  videos: { id: string; videoUrl: string }[];
  variants: { id: string; name: string; size: string | null; color: string | null; priceUzs: number | null; stockQty: number }[];
  inventory: { quantityAvailable: number } | null;
  store: {
    id: string;
    name: string;
    username: string;
    isVerified: boolean;
    deliveryInfo: string | null;
    region: string;
  };
}

export function ProductDetailModal({
  productId,
  open,
  onClose,
}: {
  productId: string | null;
  open: boolean;
  onClose: () => void;
}) {
  const { isAuthenticated, user } = useAuth();
  const { showToast } = useToast();
  const { locale, t, tr } = useI18n();

  const [product, setProduct] = useState<ProductDetail | null>(null);
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [region, setRegion] = useState('Tashkent City');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerNotes, setCustomerNotes] = useState('');
  const [submittingOrder, setSubmittingOrder] = useState(false);

  useEffect(() => {
    if (!open || !productId) {
      setCheckoutOpen(false);
      return;
    }
    setCheckoutOpen(false);
    setQuantity(1);
    setCustomerPhone(user?.phone || '');
    setLoading(true);
    api
      .get(`/catalog/products/${productId}`)
      .then((res) => {
        const d = res.data.data as ProductDetail;
        setProduct(d);
        setSelectedVariantId(d.variants[0]?.id ?? null);
      })
      .catch((err) => showToast(getApiErrorMessage(err, tr('Mahsulot yuklanmadi', 'Не удалось загрузить товар')), 'error'))
      .finally(() => setLoading(false));
  }, [open, productId, showToast, tr, user?.phone]);

  const toggleFavorite = async () => {
    if (!product) return;
    if (!isAuthenticated) {
      showToast(tr('Saqlash uchun tizimga kiring', 'Войдите, чтобы сохранить товар'), 'info');
      return;
    }
    try {
      const res = await api.post(`/social/products/${product.id}/favorite`);
      setProduct({ ...product, isFavorite: res.data.data.saved });
      showToast(
        res.data.data.saved
          ? tr('Sevimlilarga saqlandi', 'Добавлено в избранное')
          : tr('Sevimlilardan olib tashlandi', 'Удалено из избранного'),
        'success',
      );
    } catch (err) {
      showToast(getApiErrorMessage(err, tr('Saqlashda xatolik', 'Ошибка при сохранении')), 'error');
    }
  };

  const selectedVariant = product?.variants.find((v) => v.id === selectedVariantId) ?? null;
  const displayPrice =
    selectedVariant?.priceUzs ?? product?.discountUzs ?? product?.priceUzs ?? 0;
  const maxStock = selectedVariant?.stockQty ?? product?.inventory?.quantityAvailable ?? 0;

  const handleOpenCheckout = () => {
    if (!isAuthenticated) {
      showToast(tr('Buyurtma berish uchun avval tizimga kiring', 'Войдите в аккаунт для оформления заказа'), 'info');
      return;
    }
    if (!product || product.status !== 'ACTIVE' || maxStock <= 0) {
      showToast(tr('Mahsulot hozircha tugagan', 'Товара нет в наличии'), 'error');
      return;
    }
    setCheckoutOpen((v) => !v);
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!product) return;
    setSubmittingOrder(true);
    try {
      const res = await api.post('/orders', {
        productId: product.id,
        variantId: selectedVariantId,
        quantity,
        region,
        deliveryAddress,
        customerPhone,
        customerNotes: customerNotes || undefined,
      });
      const orderNum = res.data.data.orderNumber as string;
      showToast(
        tr(`Buyurtma #${orderNum} muvaffaqiyatli yuborildi!`, `Заказ #${orderNum} успешно оформлен!`),
        'success',
      );
      setCheckoutOpen(false);
      setDeliveryAddress('');
      setCustomerNotes('');
      onClose();
    } catch (err) {
      showToast(
        getApiErrorMessage(err, tr('Buyurtma yaratilmadi', 'Не удалось оформить заказ')),
        'error',
      );
    } finally {
      setSubmittingOrder(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={product?.title || tr('Mahsulot ma’lumotlari', 'Информация о товаре')}>
      {loading || !product ? (
        <Spinner label={t('common.loading')} />
      ) : (
        <div className="space-y-4">
          {product.images.length > 0 ? (
            <div className="rounded-2xl overflow-hidden bg-theme-muted">
              <MediaCarousel
                images={product.images.map((i) => i.url)}
                altPrefix={product.title}
                aspectClass="aspect-square"
              />
            </div>
          ) : product.videos.length > 0 ? (
            <video
              src={product.videos[0].videoUrl}
              controls
              playsInline
              width={480}
              height={640}
              className="w-full max-h-80 rounded-2xl bg-black object-contain"
            />
          ) : (
            <div className="h-44 rounded-2xl bg-theme-muted flex items-center justify-center text-theme-muted">
              <ShoppingBag className="h-10 w-10" />
            </div>
          )}

          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-lg font-bold text-theme-primary">{product.title}</h3>
              {product.brand && <p className="text-xs text-theme-muted">{product.brand}</p>}
            </div>
            <button
              type="button"
              onClick={() => void toggleFavorite()}
              aria-label="Save product"
              className={`rounded-xl border p-2 cursor-pointer ${
                product.isFavorite
                  ? 'border-transparent btn-theme-primary'
                  : 'border-theme text-theme-muted'
              }`}
            >
              <Bookmark className="h-4 w-4" />
            </button>
          </div>

          <div className="flex items-baseline gap-3">
            <span className="text-xl font-bold text-emerald-700">
              {formatUZS(displayPrice, locale)}
            </span>
            {product.discountUzs && !selectedVariant?.priceUzs && (
              <span className="text-sm text-neutral-400 line-through">
                {formatUZS(product.priceUzs, locale)}
              </span>
            )}
            <Badge tone={product.status === 'ACTIVE' ? 'emerald' : 'red'}>
              {product.status === 'ACTIVE'
                ? `${tr('Sotuvda bor', 'В наличии')} (${selectedVariant?.stockQty ?? product.inventory?.quantityAvailable ?? 0})`
                : tr('Tugagan', 'Нет в наличии')}
            </Badge>
          </div>

          {product.variants.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase text-neutral-500">{tr('Variantlar', 'Варианты')}</p>
              <div className="flex flex-wrap gap-2">
                {product.variants.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setSelectedVariantId(v.id)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                      selectedVariantId === v.id
                        ? 'border-transparent btn-theme-primary'
                        : 'border-theme bg-theme-surface text-theme-primary'
                    }`}
                  >
                    {v.name} {v.size ? `· ${v.size}` : ''} {v.color ? `· ${v.color}` : ''}
                  </button>
                ))}
              </div>
            </div>
          )}

          <p className="text-sm text-theme-primary whitespace-pre-line">{product.description}</p>

          <div className="rounded-xl bg-theme-muted/50 border border-theme p-3 space-y-1.5 text-xs text-theme-muted">
            <Link
              to={`/store/${product.store.username}`}
              onClick={onClose}
              className="flex items-center gap-1.5 font-semibold text-sm text-charcoal-950"
            >
              <span>{product.store.name}</span>
              {product.store.isVerified && <VerifiedBadge />}
            </Link>
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1">
                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                {product.ratingAvg.toFixed(1)} ({product.ratingCount})
              </span>
              {product.store.deliveryInfo && (
                <span className="inline-flex items-center gap-1">
                  <Truck className="h-3.5 w-3.5" />
                  {product.store.deliveryInfo}
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-2">
            <Link to={`/chats?store=${product.store.username}&product=${product.id}`} onClick={onClose}>
              <Button variant="secondary" className="w-full">
                <MessageCircle className="h-4 w-4" />
                {tr('Sotuvchiga yozish', 'Написать продавцу')}
              </Button>
            </Link>
            <Button
              className="w-full"
              disabled={product.status !== 'ACTIVE' || maxStock <= 0}
              onClick={handleOpenCheckout}
            >
              {tr('Buyurtma berish', 'Заказать')}
            </Button>
          </div>

          {checkoutOpen && (
            <form
              onSubmit={(e) => void handleSubmitOrder(e)}
              className="rounded-2xl border border-theme bg-theme-muted/50 p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-semibold text-theme-primary">
                  {tr('Buyurtma rasmiylashtirish', 'Оформление заказа')}
                </h4>
                <span className="text-sm font-bold text-theme-primary">
                  {formatUZS(displayPrice * quantity, locale)}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-theme-muted mb-1">
                    {tr('Miqdori', 'Количество')}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={Math.max(1, maxStock)}
                    value={quantity}
                    onChange={(e) => setQuantity(Math.max(1, Math.min(maxStock, Number(e.target.value) || 1)))}
                    required
                    className="w-full rounded-xl border border-theme bg-theme-surface px-3 py-2 text-sm text-theme-primary"
                  />
                </div>
                <div>
                  <label className="block text-xs text-theme-muted mb-1">
                    {tr('Telefon raqam', 'Телефон')}
                  </label>
                  <input
                    type="tel"
                    placeholder="+998901234567"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    required
                    className="w-full rounded-xl border border-theme bg-theme-surface px-3 py-2 text-sm text-theme-primary"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-theme-muted mb-1">
                    {tr('Hudud', 'Регион')}
                  </label>
                  <input
                    type="text"
                    value={region}
                    onChange={(e) => setRegion(e.target.value)}
                    required
                    className="w-full rounded-xl border border-theme bg-theme-surface px-3 py-2 text-sm text-theme-primary"
                  />
                </div>
                <div>
                  <label className="block text-xs text-theme-muted mb-1">
                    {tr('Yetkazib berish manzili', 'Адрес доставки')}
                  </label>
                  <input
                    type="text"
                    placeholder={tr('Tuman, ko‘cha, uy', 'Район, улица, дом')}
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    required
                    minLength={4}
                    className="w-full rounded-xl border border-theme bg-theme-surface px-3 py-2 text-sm text-theme-primary"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-theme-muted mb-1">
                  {tr('Izoh (ixtiyoriy)', 'Комментарий (необязательно)')}
                </label>
                <input
                  type="text"
                  placeholder={tr('Yetkazish vaqti yoki qo‘shimcha ma’lumot', 'Время доставки или пожелания')}
                  value={customerNotes}
                  onChange={(e) => setCustomerNotes(e.target.value)}
                  className="w-full rounded-xl border border-theme bg-theme-surface px-3 py-2 text-sm text-theme-primary"
                />
              </div>

              <Button type="submit" className="w-full" loading={submittingOrder}>
                {tr('Buyurtmani tasdiqlash', 'Подтвердить заказ')}
              </Button>
            </form>
          )}
        </div>
      )}
    </Modal>
  );
}
