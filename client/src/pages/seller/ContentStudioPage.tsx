import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Clapperboard,
  ImagePlus,
  Video,
  Trash2,
  Send,
  ShoppingBag,
  Eye,
  Heart,
  MessageCircle,
  Play,
  X,
  Calendar,
  ChevronDown,
  ChevronUp,
  Film,
  PlusCircle,
} from 'lucide-react';
import { api, getApiErrorMessage } from '../../lib/api';
import { formatDateTime, formatUZS } from '../../lib/format';
import { useI18n } from '../../i18n/I18nContext';
import { useToast } from '../../context/ToastContext';
import { Modal } from '../../components/ui/Modal';
import { MediaCarousel } from '../../components/feed/MediaCarousel';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Spinner,
} from '../../components/ui/Primitives';

interface SellerProductOption {
  id: string;
  title: string;
  priceUzs: number;
  discountUzs: number | null;
}

interface StudioPost {
  id: string;
  type: 'VIDEO' | 'PHOTO' | 'MULTI_IMAGE' | 'PROMOTION' | 'DEMO' | 'ANNOUNCEMENT';
  status: 'DRAFT' | 'SCHEDULED' | 'PUBLISHED';
  caption: string | null;
  hashtags: string[];
  mediaUrls: string[];
  viewCount: number;
  likeCount: number;
  commentCount: number;
  shareCount: number;
  createdAt: string;
  product: { id: string; title: string; priceUzs: number; discountUzs: number | null } | null;
  video: { id: string; videoUrl: string } | null;
}

interface PostComment {
  id: string;
  body: string;
  createdAt: string;
  user: {
    id: string;
    fullName: string;
    username: string;
    avatarUrl?: string | null;
  };
}

type StudioTab = 'compose' | 'library';
type LibraryFilter = 'ALL' | 'VIDEO' | 'POST';

export function ContentStudioPage() {
  const { locale, t, tr } = useI18n();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [activeTab, setActiveTab] = useState<StudioTab>('compose');
  const [libraryFilter, setLibraryFilter] = useState<LibraryFilter>('ALL');

  const [posts, setPosts] = useState<StudioPost[]>([]);
  const [products, setProducts] = useState<SellerProductOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Composer state
  const [postType, setPostType] = useState<StudioPost['type']>('VIDEO');
  const [videoUrl, setVideoUrl] = useState('');
  const [mediaUrls, setMediaUrls] = useState<string[]>([]);
  const [caption, setCaption] = useState('');
  const [hashtagsText, setHashtagsText] = useState('');
  const [productId, setProductId] = useState('');
  const [status, setStatus] = useState<'PUBLISHED' | 'DRAFT' | 'SCHEDULED'>('PUBLISHED');
  const [scheduledAt, setScheduledAt] = useState('');

  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Detail & Comments modal state
  const [selectedPost, setSelectedPost] = useState<StudioPost | null>(null);
  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState<PostComment[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [replyBody, setReplyBody] = useState('');
  const [replySubmitting, setReplySubmitting] = useState(false);

  const loadStudio = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [postsRes, prodRes] = await Promise.all([
        api.get('/seller/posts'),
        api.get('/seller/products'),
      ]);
      setPosts(postsRes.data.data);
      setProducts(prodRes.data.data);
    } catch (err) {
      setError(getApiErrorMessage(err, tr('Kontent studiya yuklanmadi', 'Не удалось загрузить Контент-студию')));
    } finally {
      setLoading(false);
    }
  }, [tr]);

  useEffect(() => {
    void loadStudio();
  }, [loadStudio]);

  useEffect(() => {
    const mode = searchParams.get('new');
    const tab = searchParams.get('tab');
    if (mode === 'video') {
      setActiveTab('compose');
      setPostType('VIDEO');
      setSearchParams({}, { replace: true });
    } else if (mode === 'photo') {
      setActiveTab('compose');
      setPostType('PHOTO');
      setSearchParams({}, { replace: true });
    } else if (tab === 'library') {
      setActiveTab('library');
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const handleUpload = async (files: FileList | null, kind: 'VIDEO' | 'IMAGE') => {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      const formData = new FormData();
      Array.from(files).forEach((f) => formData.append('files', f));
      const res = await api.post('/media/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const uploaded = res.data.data as { url: string; kind: 'VIDEO' | 'IMAGE' }[];
      if (kind === 'VIDEO') {
        const vid = uploaded.find((u) => u.kind === 'VIDEO');
        if (!vid) {
          showToast(tr('Iltimos .mp4, .webm yoki .mov video tanlang', 'Выберите видео .mp4, .webm или .mov'), 'error');
        } else {
          setVideoUrl(vid.url);
          showToast(tr('Video yuklandi!', 'Видео загружено!'), 'success');
        }
      } else {
        const imgs = uploaded.filter((u) => u.kind === 'IMAGE').map((u) => u.url);
        setMediaUrls((prev) => [...prev, ...imgs].slice(0, 10));
        if (imgs.length > 1 && postType === 'PHOTO') {
          setPostType('MULTI_IMAGE');
        }
        showToast(tr('Rasmlar yuklandi!', 'Изображения загружены!'), 'success');
      }
    } catch (err) {
      showToast(getApiErrorMessage(err, tr('Fayl yuklanmadi', 'Ошибка загрузки')), 'error');
    } finally {
      setUploading(false);
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const hashtags = hashtagsText
        .split(/[\s,]+/)
        .map((s) => s.replace(/^#/, '').trim())
        .filter(Boolean);

      await api.post('/seller/posts', {
        type: postType,
        caption: caption.trim() || null,
        hashtags,
        mediaUrls,
        videoUrl: videoUrl || null,
        productId: productId || null,
        status,
        scheduledAt: status === 'SCHEDULED' && scheduledAt ? new Date(scheduledAt).toISOString() : null,
      });

      setVideoUrl('');
      setMediaUrls([]);
      setCaption('');
      setHashtagsText('');
      setProductId('');
      setStatus('PUBLISHED');
      setScheduledAt('');
      showToast(
        status === 'DRAFT'
          ? tr('Qoralama saqlandi!', 'Черновик сохранён!')
          : tr('Kontent muvaffaqiyatli joylandi!', 'Контент успешно опубликован!'),
        'success',
      );
      await loadStudio();
      setActiveTab('library');
    } catch (err) {
      showToast(getApiErrorMessage(err, tr('Postni joylab bo‘lmadi', 'Не удалось опубликовать пост')), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePublishDraft = async (id: string) => {
    try {
      await api.patch(`/seller/posts/${id}`, { status: 'PUBLISHED' });
      showToast(tr('Post chop etildi!', 'Пост опубликован!'), 'success');
      if (selectedPost?.id === id) {
        setSelectedPost((prev) => (prev ? { ...prev, status: 'PUBLISHED' } : prev));
      }
      await loadStudio();
    } catch (err) {
      showToast(getApiErrorMessage(err, tr('Qoralamani chop etib bo‘lmadi', 'Не удалось опубликовать черновик')), 'error');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await api.delete(`/seller/posts/${id}`);
      showToast(tr('Post o‘chirildi', 'Пост удалён'), 'success');
      if (selectedPost?.id === id) {
        setSelectedPost(null);
      }
      await loadStudio();
    } catch (err) {
      showToast(getApiErrorMessage(err, tr('Postni o‘chirib bo‘lmadi', 'Не удалось удалить пост')), 'error');
    }
  };

  const openPostDetail = (post: StudioPost) => {
    setSelectedPost(post);
    setShowComments(false);
    setComments([]);
    setReplyBody('');
  };

  const loadCommentsForPost = async (postId: string) => {
    setCommentsLoading(true);
    try {
      const res = await api.get(`/social/posts/${postId}/comments`);
      setComments(res.data.data);
    } catch (err) {
      showToast(getApiErrorMessage(err, tr('Izohlarni yuklab bo‘lmadi', 'Не удалось загрузить комментарии')), 'error');
    } finally {
      setCommentsLoading(false);
    }
  };

  const handleToggleComments = async () => {
    if (!selectedPost) return;
    const next = !showComments;
    setShowComments(next);
    if (next) {
      await loadCommentsForPost(selectedPost.id);
    }
  };

  const handleSellerReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPost || !replyBody.trim() || replySubmitting) return;
    setReplySubmitting(true);
    try {
      const res = await api.post(`/social/posts/${selectedPost.id}/comments`, {
        body: replyBody.trim(),
      });
      setComments((prev) => [res.data.data, ...prev]);
      setReplyBody('');
      setSelectedPost((prev) =>
        prev ? { ...prev, commentCount: prev.commentCount + 1 } : prev,
      );
      setPosts((prev) =>
        prev.map((p) =>
          p.id === selectedPost.id ? { ...p, commentCount: p.commentCount + 1 } : p,
        ),
      );
      showToast(tr('Izoh yuborildi', 'Комментарий отправлен'), 'success');
    } catch (err) {
      showToast(getApiErrorMessage(err, tr('Izoh yuborilmadi', 'Не удалось отправить комментарий')), 'error');
    } finally {
      setReplySubmitting(false);
    }
  };

  const videoPosts = useMemo(
    () => posts.filter((p) => Boolean(p.video?.videoUrl) || p.type === 'VIDEO'),
    [posts],
  );
  const nonVideoPosts = useMemo(
    () => posts.filter((p) => !p.video?.videoUrl && p.type !== 'VIDEO'),
    [posts],
  );
  const filteredPosts = useMemo(() => {
    if (libraryFilter === 'VIDEO') return videoPosts;
    if (libraryFilter === 'POST') return nonVideoPosts;
    return posts;
  }, [libraryFilter, nonVideoPosts, posts, videoPosts]);

  const attachedProduct = products.find((p) => p.id === productId) ?? null;

  if (loading) return <Spinner label={t('common.loading')} />;
  if (error) return <ErrorBanner message={error} onRetry={() => void loadStudio()} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-theme-primary">{t('seller.nav.studio')}</h1>
          <p className="text-sm text-theme-muted">
            {tr(
              'Video va postlarni yuklang yoki joylangan kontentlar katalogi va izohlarini kuzating.',
              'Загружайте видео и посты или просматривайте опубликованный каталог и комментарии.',
            )}
          </p>
        </div>

        {/* Content Studio Catalog Switcher */}
        <div
          role="tablist"
          aria-label={tr('Kontent studiya bo‘limlari', 'Разделы Контент-студии')}
          className="inline-flex rounded-2xl border border-theme bg-theme-surface p-1 gap-1 self-start"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'compose'}
            onClick={() => setActiveTab('compose')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors cursor-pointer ${
              activeTab === 'compose'
                ? 'btn-theme-primary'
                : 'text-theme-muted hover:text-theme-primary hover:bg-theme-muted'
            }`}
          >
            <PlusCircle className="h-4 w-4" />
            <span>{tr('Video / Post yuklash', 'Загрузить видео / пост')}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'library'}
            onClick={() => setActiveTab('library')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors cursor-pointer ${
              activeTab === 'library'
                ? 'btn-theme-primary'
                : 'text-theme-muted hover:text-theme-primary hover:bg-theme-muted'
            }`}
          >
            <Film className="h-4 w-4" />
            <span>{tr('Videolar va postlar', 'Видео и посты')} ({posts.length})</span>
          </button>
        </div>
      </div>

      {/* TAB 1: ONLY VIDEO & POST UPLOAD COMPOSER */}
      {activeTab === 'compose' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Card className="p-5 sm:p-6 lg:col-span-7">
            <form onSubmit={handlePublish} className="space-y-4">
              {/* Simple Type Selector */}
              <div>
                <p className="text-sm font-medium text-theme-primary mb-2">{tr('1. Kontent turi', '1. Тип контента')}</p>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { key: 'VIDEO' as const, label: tr('Video yuklash (9:16)', 'Загрузить видео (9:16)') },
                    { key: 'PHOTO' as const, label: tr('Post yuklash (Rasm)', 'Создать пост (Фото)') },
                    { key: 'PROMOTION' as const, label: tr('Aksiya / Demo', 'Акция / Демо') },
                  ].map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setPostType(opt.key)}
                      className={`rounded-xl border px-3 py-2.5 text-xs font-semibold cursor-pointer transition-colors ${
                        postType === opt.key || (opt.key === 'PHOTO' && postType === 'MULTI_IMAGE')
                          ? 'border-transparent btn-theme-primary'
                          : 'border-theme bg-theme-surface text-theme-primary hover:bg-theme-muted'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Media Upload Box */}
              <div>
                <p className="text-sm font-medium text-theme-primary mb-2">
                  2. {postType === 'VIDEO'
                    ? tr('Video fayl yuklash (.mp4, .webm)', 'Загрузить видео (.mp4, .webm)')
                    : tr('Rasm yoki video yuklash', 'Загрузить фото или видео')}
                </p>

                {(postType === 'VIDEO' || postType === 'DEMO') && (
                  <label className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-theme bg-theme-muted/50 p-6 text-center hover:bg-theme-muted cursor-pointer mb-3">
                    <Video className="h-7 w-7 text-theme-accent mb-2" />
                    <span className="text-sm font-semibold text-theme-primary">
                      {uploading
                        ? tr('Yuklanmoqda...', 'Загрузка...')
                        : videoUrl
                          ? tr('Video yuklandi ✓ (almashtirish)', 'Видео загружено ✓ (заменить)')
                          : tr('9:16 Video tanlash', 'Выбрать видео 9:16')}
                    </span>
                    <span className="text-xs text-theme-muted mt-0.5">
                      {tr('MP4, WebM, MOV · maks. 100 MB', 'MP4, WebM, MOV · макс. 100 МБ')}
                    </span>
                    <input
                      type="file"
                      accept="video/mp4,video/webm,video/quicktime"
                      disabled={uploading}
                      onChange={(e) => void handleUpload(e.target.files, 'VIDEO')}
                      className="visually-hidden"
                    />
                  </label>
                )}

                {postType !== 'VIDEO' && (
                  <div className="space-y-2">
                    <div className="flex flex-wrap gap-2">
                      {mediaUrls.map((url, idx) => (
                        <div
                          key={url}
                          className="relative h-20 w-20 rounded-xl overflow-hidden border border-theme"
                        >
                          <img src={url} alt="" className="h-full w-full object-cover" />
                          <button
                            type="button"
                            onClick={() => setMediaUrls((prev) => prev.filter((_, i) => i !== idx))}
                            aria-label={tr('Rasmni olib tashlash', 'Удалить фото')}
                            className="absolute top-0.5 right-0.5 rounded-full bg-black/70 p-0.5 text-white cursor-pointer"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                      <label className="flex h-20 w-24 flex-col items-center justify-center rounded-xl border-2 border-dashed border-theme bg-theme-muted/40 text-xs text-theme-primary hover:bg-theme-muted cursor-pointer">
                        <ImagePlus className="h-5 w-5 mb-1" />
                        <span>{uploading ? '...' : tr('Rasm qo‘shish', 'Добавить фото')}</span>
                        <input
                          type="file"
                          accept="image/*"
                          multiple
                          disabled={uploading}
                          onChange={(e) => void handleUpload(e.target.files, 'IMAGE')}
                          className="visually-hidden"
                        />
                      </label>
                    </div>
                  </div>
                )}
              </div>

              {/* Attach Product */}
              <div>
                <label htmlFor="studio-product" className="block text-sm font-medium text-theme-primary mb-1">
                  {tr('3. Mahsulot biriktirish (xaridor Reels ichidan ochishi uchun)', '3. Прикрепить товар (чтобы покупатель открыл его из Reels)')}
                </label>
                <select
                  id="studio-product"
                  value={productId}
                  onChange={(e) => setProductId(e.target.value)}
                  className="w-full min-h-11 rounded-xl border border-theme bg-theme-surface text-theme-primary px-3 text-sm"
                >
                  <option value="">{tr('Mahsulot biriktirilmagan', 'Товар не прикреплён')}</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title} — {formatUZS(p.discountUzs ?? p.priceUzs, locale)}
                    </option>
                  ))}
                </select>
              </div>

              {/* Caption & Hashtags */}
              <div>
                <label htmlFor="studio-caption" className="block text-sm font-medium text-theme-primary mb-1">
                  {tr('4. Tavsif (Caption)', '4. Описание (текст поста)')}
                </label>
                <textarea
                  id="studio-caption"
                  rows={3}
                  placeholder={tr("Yangi kolleksiya yetib keldi! Toshkent bo'ylab bepul yetkazib berish...", 'Новая коллекция уже в наличии! Бесплатная доставка по Ташкенту...')}
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  className="w-full rounded-xl border border-theme bg-theme-surface text-theme-primary p-3 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="studio-tags" className="block text-xs font-medium text-theme-muted mb-1">
                    {tr('Hashtaglar', 'Хэштеги')}
                  </label>
                  <input
                    id="studio-tags"
                    type="text"
                    placeholder="#toshkent #chegirma #yangi"
                    value={hashtagsText}
                    onChange={(e) => setHashtagsText(e.target.value)}
                    className="w-full min-h-10 rounded-xl border border-theme bg-theme-surface text-theme-primary px-3 text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="studio-status" className="block text-xs font-medium text-theme-muted mb-1">
                    {tr('Joylashtirish holati', 'Статус публикации')}
                  </label>
                  <select
                    id="studio-status"
                    value={status}
                    onChange={(e) => setStatus(e.target.value as 'PUBLISHED' | 'DRAFT' | 'SCHEDULED')}
                    className="w-full min-h-10 rounded-xl border border-theme bg-theme-surface text-theme-primary px-3 text-sm"
                  >
                    <option value="PUBLISHED">{tr('Darhol chop etish', 'Опубликовать сразу')}</option>
                    <option value="DRAFT">{tr('Qoralama sifatida saqlash', 'Сохранить как черновик')}</option>
                    <option value="SCHEDULED">{tr('Keyinroqqa rejalashtirish', 'Запланировать')}</option>
                  </select>
                </div>
              </div>

              {status === 'SCHEDULED' && (
                <div>
                  <label htmlFor="studio-schedule" className="block text-xs font-medium text-theme-muted mb-1">
                    {tr('Chop etish vaqti', 'Время публикации')}
                  </label>
                  <input
                    id="studio-schedule"
                    type="datetime-local"
                    required
                    value={scheduledAt}
                    onChange={(e) => setScheduledAt(e.target.value)}
                    className="w-full min-h-10 rounded-xl border border-theme bg-theme-surface text-theme-primary px-3 text-sm"
                  />
                </div>
              )}

              <Button type="submit" loading={submitting || uploading} size="lg" className="w-full">
                <Send className="h-4 w-4" />
                {status === 'DRAFT' ? tr('Qoralamani saqlash', 'Сохранить черновик') : tr('Chop etish', 'Опубликовать')}
              </Button>
            </form>
          </Card>

          {/* Live 9:16 Reels Preview */}
          <div className="lg:col-span-5 flex flex-col items-center">
            <p className="text-xs font-semibold uppercase tracking-wide text-theme-muted mb-2">
              {tr("Jonli ko'rinish (Reels)", 'Предпросмотр (Reels)')}
            </p>
            <div className="relative w-full max-w-[300px] aspect-[9/16] rounded-2xl overflow-hidden bg-black text-white shadow-xl flex items-center justify-center">
              {videoUrl ? (
                <video
                  src={videoUrl}
                  controls
                  muted
                  playsInline
                  className="h-full w-full object-cover"
                />
              ) : mediaUrls[0] ? (
                <img src={mediaUrls[0]} alt="" className="h-full w-full object-cover" />
              ) : (
                <div className="p-6 text-center text-neutral-400 space-y-2">
                  <Clapperboard className="h-10 w-10 mx-auto" />
                  <p className="text-xs">{tr("Video yoki rasm yuklasangiz, shu yerda ko'rinadi", 'Загрузите видео или фото — превью появится здесь')}</p>
                </div>
              )}

              <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent p-4 space-y-2">
                <p className="text-xs line-clamp-2 text-neutral-100">
                  {caption || tr('Sizning tavsifingiz shu yerda ko‘rinadi...', 'Здесь будет отображаться описание...')}
                </p>
                {attachedProduct && (
                  <div className="rounded-xl bg-white/95 px-3 py-2 text-[#263C32] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <ShoppingBag className="h-4 w-4 shrink-0" />
                      <span className="text-xs font-semibold truncate">{attachedProduct.title}</span>
                    </div>
                    <span className="text-xs font-bold text-[#263C32] shrink-0">
                      {formatUZS(attachedProduct.discountUzs ?? attachedProduct.priceUzs, locale)}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: VIDEOLAR VA POSTLAR CATALOG */}
      {activeTab === 'library' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {[
                { key: 'ALL' as const, label: `${tr('Barchasi', 'Все')} (${posts.length})` },
                { key: 'VIDEO' as const, label: `${tr('Videolar', 'Видео')} (${videoPosts.length})` },
                { key: 'POST' as const, label: `${tr('Postlar', 'Посты')} (${nonVideoPosts.length})` },
              ].map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setLibraryFilter(f.key)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold border transition-colors cursor-pointer ${
                    libraryFilter === f.key
                      ? 'border-transparent btn-theme-primary'
                      : 'border-theme bg-theme-surface text-theme-muted hover:text-theme-primary'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <Button size="sm" variant="secondary" onClick={() => setActiveTab('compose')}>
              <PlusCircle className="h-4 w-4" />
              {tr('Yangi video / post qo‘shish', 'Добавить видео / пост')}
            </Button>
          </div>

          {filteredPosts.length === 0 ? (
            <EmptyState
              icon={<Clapperboard className="h-6 w-6" />}
              title={tr('Hali kontent yuklanmagan', 'Контент пока не загружен')}
              description={tr('Video yoki post yuklash bo‘limidan birinchi kontentingizni joylang.', 'Опубликуйте первое видео или пост на вкладке загрузки.')}
              action={
                <Button size="sm" onClick={() => setActiveTab('compose')}>
                  {tr('Yuklash bo‘limiga o‘tish', 'Перейти к загрузке')}
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {filteredPosts.map((post) => {
                const isVideo = Boolean(post.video?.videoUrl);
                return (
                  <Card
                    key={post.id}
                    className="overflow-hidden flex flex-col justify-between group transition-shadow hover:shadow-lg"
                  >
                    <button
                      type="button"
                      onClick={() => openPostDetail(post)}
                      className="text-left w-full cursor-pointer focus:outline-none"
                    >
                      <div className="aspect-[9/12] bg-black relative overflow-hidden flex items-center justify-center text-white">
                        {post.video?.videoUrl ? (
                          <video
                            src={`${post.video.videoUrl}#t=0.1`}
                            muted
                            playsInline
                            preload="metadata"
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                          />
                        ) : post.mediaUrls[0] ? (
                          <img
                            src={post.mediaUrls[0]}
                            alt=""
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                          />
                        ) : (
                          <Clapperboard className="h-9 w-9 text-neutral-500" />
                        )}

                        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/25" />

                        <div className="absolute top-2.5 left-2.5 flex flex-wrap gap-1.5">
                          <Badge tone="charcoal">{post.type}</Badge>
                          <Badge tone={post.status === 'PUBLISHED' ? 'emerald' : 'amber'}>
                            {post.status}
                          </Badge>
                        </div>

                        {isVideo && (
                          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-black/55 backdrop-blur-sm text-white border border-white/25 transition-transform group-hover:scale-110">
                              <Play className="h-5 w-5 fill-white ml-0.5" />
                            </span>
                          </div>
                        )}

                        <div className="absolute inset-x-0 bottom-0 p-3 flex items-center justify-between text-xs text-white/95">
                          <span className="inline-flex items-center gap-1 font-medium">
                            <Eye className="h-3.5 w-3.5" /> {post.viewCount}
                          </span>
                          <span className="inline-flex items-center gap-1 font-medium">
                            <Heart className="h-3.5 w-3.5" /> {post.likeCount}
                          </span>
                          <span className="inline-flex items-center gap-1 font-medium">
                            <MessageCircle className="h-3.5 w-3.5" /> {post.commentCount}
                          </span>
                        </div>
                      </div>

                      <div className="p-3.5 space-y-1.5">
                        <p className="text-sm font-medium text-theme-primary line-clamp-2">
                          {post.caption || tr('Tavsif kiritilmagan', 'Без описания')}
                        </p>
                        {post.product && (
                          <p className="text-xs font-medium text-theme-accent truncate">
                            {post.product.title}
                          </p>
                        )}
                      </div>
                    </button>

                    <div className="flex items-center justify-between gap-2 border-t border-theme px-3.5 py-2.5">
                      <button
                        type="button"
                        onClick={() => openPostDetail(post)}
                        className="text-xs font-semibold text-theme-accent hover:underline cursor-pointer"
                      >
                        {tr('Batafsil va izohlar', 'Подробнее и комментарии')}
                      </button>
                      <div className="flex items-center gap-1.5">
                        {post.status !== 'PUBLISHED' && (
                          <Button size="sm" onClick={() => void handlePublishDraft(post.id)}>
                            {tr('Chop etish', 'Опубликовать')}
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="danger"
                          aria-label={t('common.delete')}
                          onClick={() => void handleDelete(post.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Selected Video / Post Detail Modal */}
      <Modal
        open={Boolean(selectedPost)}
        onClose={() => setSelectedPost(null)}
        title={selectedPost?.video?.videoUrl ? tr('Video tafsilotlari', 'Детали видео') : tr('Post tafsilotlari', 'Детали поста')}
        size="xl"
      >
        {selectedPost && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Media Player / Viewer */}
            <div className="lg:col-span-6">
              <div className="rounded-2xl overflow-hidden bg-black flex items-center justify-center max-h-[68dvh]">
                {selectedPost.video?.videoUrl ? (
                  <video
                    key={selectedPost.video.videoUrl}
                    src={selectedPost.video.videoUrl}
                    controls
                    autoPlay
                    playsInline
                    className="w-full max-h-[68dvh] object-contain"
                  />
                ) : selectedPost.mediaUrls.length > 1 ? (
                  <MediaCarousel
                    images={selectedPost.mediaUrls}
                    altPrefix={selectedPost.caption || 'Post'}
                    aspectClass="aspect-[4/5]"
                  />
                ) : selectedPost.mediaUrls[0] ? (
                  <img
                    src={selectedPost.mediaUrls[0]}
                    alt={selectedPost.caption || 'Post'}
                    className="w-full max-h-[68dvh] object-contain"
                  />
                ) : (
                  <div className="py-24 text-neutral-400 text-center space-y-2">
                    <Clapperboard className="h-10 w-10 mx-auto" />
                    <p className="text-xs">{tr('Media mavjud emas', 'Медиафайлы отсутствуют')}</p>
                  </div>
                )}
              </div>
            </div>

            {/* Post Metadata, Metrics & Interactive Comments */}
            <div className="lg:col-span-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Badge tone="charcoal">{selectedPost.type}</Badge>
                  <Badge tone={selectedPost.status === 'PUBLISHED' ? 'emerald' : 'amber'}>
                    {selectedPost.status}
                  </Badge>
                </div>
                <span className="inline-flex items-center gap-1.5 text-xs text-theme-muted">
                  <Calendar className="h-3.5 w-3.5" />
                  {formatDateTime(selectedPost.createdAt, locale)}
                </span>
              </div>

              <div className="rounded-2xl border border-theme bg-theme-muted/30 p-4 space-y-2">
                <p className="text-sm text-theme-primary whitespace-pre-line">
                  {selectedPost.caption || tr('Tavsif kiritilmagan', 'Без описания')}
                </p>
                {selectedPost.hashtags.length > 0 && (
                  <p className="text-xs text-theme-accent font-medium">
                    {selectedPost.hashtags.map((h) => `#${h}`).join(' ')}
                  </p>
                )}
                {selectedPost.product && (
                  <div className="mt-2 rounded-xl border border-theme bg-theme-surface p-2.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <ShoppingBag className="h-4 w-4 shrink-0 text-theme-accent" />
                      <span className="text-xs font-semibold text-theme-primary truncate">
                        {selectedPost.product.title}
                      </span>
                    </div>
                    <span className="text-xs font-bold text-theme-accent shrink-0">
                      {formatUZS(
                        selectedPost.product.discountUzs ?? selectedPost.product.priceUzs,
                        locale,
                      )}
                    </span>
                  </div>
                )}
              </div>

              {/* Metrics Strip */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-2xl border border-theme bg-theme-surface p-3 text-center">
                  <div className="flex items-center justify-center gap-1.5 text-theme-muted text-xs">
                    <Eye className="h-4 w-4" />
                    <span>{tr('Ko‘rilgan', 'Просмотры')}</span>
                  </div>
                  <p className="mt-1 text-lg font-bold text-theme-primary">
                    {selectedPost.viewCount}
                  </p>
                </div>

                <div className="rounded-2xl border border-theme bg-theme-surface p-3 text-center">
                  <div className="flex items-center justify-center gap-1.5 text-theme-muted text-xs">
                    <Heart className="h-4 w-4" />
                    <span>{tr('Likelar', 'Лайки')}</span>
                  </div>
                  <p className="mt-1 text-lg font-bold text-theme-primary">
                    {selectedPost.likeCount}
                  </p>
                </div>

                <button
                  type="button"
                  aria-expanded={showComments}
                  onClick={() => void handleToggleComments()}
                  className={`rounded-2xl border p-3 text-center transition-colors cursor-pointer ${
                    showComments
                      ? 'border-transparent btn-theme-primary'
                      : 'border-theme bg-theme-surface hover:bg-theme-muted'
                  }`}
                >
                  <div className="flex items-center justify-center gap-1.5 text-xs opacity-90">
                    <MessageCircle className="h-4 w-4" />
                    <span>{tr('Kamentlar', 'Комменты')}</span>
                    {showComments ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                  </div>
                  <p className="mt-1 text-lg font-bold">{selectedPost.commentCount}</p>
                </button>
              </div>

              {!showComments && (
                <button
                  type="button"
                  onClick={() => void handleToggleComments()}
                  className="w-full rounded-xl border border-theme bg-theme-muted/40 hover:bg-theme-muted px-4 py-2.5 text-xs font-semibold text-theme-primary flex items-center justify-center gap-2 cursor-pointer"
                >
                  <MessageCircle className="h-4 w-4" />
                  <span>{tr('Kamentlarni ko‘rish', 'Посмотреть комментарии')} ({selectedPost.commentCount})</span>
                </button>
              )}

              {/* Comments Panel */}
              {showComments && (
                <div className="rounded-2xl border border-theme bg-theme-muted/25 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-theme-primary">
                      {tr('Yozilgan kamentlar', 'Написанные комментарии')} ({comments.length})
                    </h3>
                  </div>

                  {commentsLoading ? (
                    <Spinner label={t('common.loading')} />
                  ) : comments.length === 0 ? (
                    <p className="py-5 text-center text-xs text-theme-muted">
                      {tr('Bu kontentga hali kament yozilmagan.', 'К этому контенту пока нет комментариев.')}
                    </p>
                  ) : (
                    <div className="space-y-2.5 max-h-64 overflow-y-auto overscroll-contain pr-1">
                      {comments.map((c) => {
                        const displayName = c.user.fullName || c.user.username;
                        return (
                          <div
                            key={c.id}
                            className="rounded-xl border border-theme bg-theme-surface p-3 space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-semibold text-theme-primary truncate">
                                {displayName}
                              </span>
                              <span className="text-theme-muted shrink-0">
                                {formatDateTime(c.createdAt, locale)}
                              </span>
                            </div>
                            <p className="text-sm text-theme-primary whitespace-pre-line">
                              {c.body}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Quick reply box */}
                  <form onSubmit={handleSellerReply} className="flex gap-2 pt-1">
                    <input
                      type="text"
                      value={replyBody}
                      onChange={(e) => setReplyBody(e.target.value)}
                      placeholder={tr('Javob yozish...', 'Ответить...')}
                      className="flex-1 min-h-10 rounded-xl border border-theme bg-theme-surface text-theme-primary px-3 text-xs"
                    />
                    <Button
                      type="submit"
                      size="sm"
                      loading={replySubmitting}
                      disabled={!replyBody.trim()}
                    >
                      <Send className="h-3.5 w-3.5" />
                    </Button>
                  </form>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-theme">
                {selectedPost.status !== 'PUBLISHED' && (
                  <Button size="sm" onClick={() => void handlePublishDraft(selectedPost.id)}>
                    {tr('Chop etish', 'Опубликовать')}
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => void handleDelete(selectedPost.id)}
                >
                  <Trash2 className="h-4 w-4" />
                  <span>{t('common.delete')}</span>
                </Button>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
