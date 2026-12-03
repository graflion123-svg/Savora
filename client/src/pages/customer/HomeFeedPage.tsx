import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Heart,
  MessageCircle,
  Share2,
  Bookmark,
  Volume2,
  VolumeX,
  Play,
  ChevronUp,
  ChevronDown,
  ShoppingBag,
  Flag,
  Video,
  Store,
  PlusCircle,
} from 'lucide-react';
import { ROLES } from '@savat/shared';
import { api, getApiErrorMessage } from '../../lib/api';
import { formatCompactNumber, formatUZS } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useI18n } from '../../i18n/I18nContext';
import { MediaCarousel } from '../../components/feed/MediaCarousel';
import { CommentsModal, CommentsPanel } from '../../components/feed/CommentsModal';
import { ProductDetailModal } from '../../components/feed/ProductDetailModal';
import { Modal } from '../../components/ui/Modal';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Spinner,
  VerifiedBadge,
} from '../../components/ui/Primitives';

interface FeedPost {
  id: string;
  type: string;
  caption: string | null;
  hashtags: string[];
  mediaUrls: string[];
  likeCount: number;
  commentCount: number;
  shareCount: number;
  viewCount: number;
  isLiked: boolean;
  isSaved: boolean;
  isFollowingStore: boolean;
  store: {
    id: string;
    name: string;
    username: string;
    logoUrl: string | null;
    isVerified: boolean;
    followerCount: number;
  };
  product: {
    id: string;
    title: string;
    priceUzs: number;
    discountUzs: number | null;
    images: { url: string }[];
  } | null;
  video: {
    id: string;
    videoUrl: string;
    thumbnailUrl: string | null;
    aspectRatio: string;
  } | null;
}

export function HomeFeedPage() {
  const { isAuthenticated, hasRole } = useAuth();
  const { locale, t, tr } = useI18n();
  const { showToast } = useToast();

  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [filter, setFilter] = useState<'all' | 'reels' | 'following'>('reels');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeIndex, setActiveIndex] = useState(0);
  const [muted, setMuted] = useState(true);
  const [pausedMap, setPausedMap] = useState<Record<string, boolean>>({});
  const [landscapeMap, setLandscapeMap] = useState<Record<string, boolean>>({});

  const [commentsPostId, setCommentsPostId] = useState<string | null>(null);
  const [productModalId, setProductModalId] = useState<string | null>(null);
  const [reportTargetId, setReportTargetId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState('Nomunosib kontent');
  const [isDesktopLayout, setIsDesktopLayout] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 1024px)').matches : false,
  );

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = (e: MediaQueryListEvent) => setIsDesktopLayout(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Keep desktop side comments synced to the active Reel while scrolling
  useEffect(() => {
    if (isDesktopLayout && filter === 'reels' && commentsPostId && posts[activeIndex]) {
      setCommentsPostId(posts[activeIndex].id);
    }
  }, [activeIndex, commentsPostId, filter, isDesktopLayout, posts]);

  const scrollerRef = useRef<HTMLDivElement>(null);
  const slideRefs = useRef<(HTMLDivElement | null)[]>([]);
  const videoRefs = useRef<(HTMLVideoElement | null)[]>([]);
  const viewedIds = useRef<Set<string>>(new Set());

  const loadFeed = useCallback(async (mode: 'all' | 'reels' | 'following') => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/catalog/feed', {
        params: mode === 'all' ? {} : { filter: mode },
      });
      setPosts(res.data.data.items);
      setActiveIndex(0);
    } catch (err) {
      setError(getApiErrorMessage(err, tr('Lentani yuklab bo‘lmadi', 'Не удалось загрузить ленту')));
    } finally {
      setLoading(false);
    }
  }, [tr]);

  useEffect(() => {
    void loadFeed(filter);
  }, [filter, loadFeed]);

  // Sync active snapped reel & video playback (scrollsnapchange + IntersectionObserver fallback)
  useEffect(() => {
    if (filter !== 'reels') return;
    const scroller = scrollerRef.current;
    if (!scroller || posts.length === 0) return;

    const updateActiveByIndex = (idx: number) => {
      setActiveIndex(idx);
      const activePost = posts[idx];
      if (activePost && !viewedIds.current.has(activePost.id)) {
        viewedIds.current.add(activePost.id);
        void api.post(`/social/posts/${activePost.id}/view`).catch(() => {});
      }
    };

    // Track view for initial active reel right away
    if (posts[0] && !viewedIds.current.has(posts[0].id)) {
      viewedIds.current.add(posts[0].id);
      void api.post(`/social/posts/${posts[0].id}/view`).catch(() => {});
    }

    if ('onscrollsnapchange' in HTMLElement.prototype) {
      const onSnap = (ev: Event) => {
        const snapEvent = ev as Event & { snapTargetBlock?: HTMLElement | null };
        const target = snapEvent.snapTargetBlock;
        if (!target) return;
        const idx = Number(target.dataset.index);
        if (!Number.isNaN(idx)) updateActiveByIndex(idx);
      };
      scroller.addEventListener('scrollsnapchange', onSnap);
      return () => scroller.removeEventListener('scrollsnapchange', onSnap);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.65) {
            const idx = Number((entry.target as HTMLElement).dataset.index);
            if (!Number.isNaN(idx)) updateActiveByIndex(idx);
          }
        }
      },
      { root: scroller, threshold: [0.65] },
    );

    slideRefs.current.forEach((el) => {
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, [posts, filter]);

  // Track post views in grid feed ('all' / 'following') once visible
  useEffect(() => {
    if (filter === 'reels' || posts.length === 0) return;
    const cards = Array.from(document.querySelectorAll<HTMLElement>('[data-feed-post-id]'));
    if (cards.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.5) {
            const postId = (entry.target as HTMLElement).dataset.feedPostId;
            if (postId && !viewedIds.current.has(postId)) {
              viewedIds.current.add(postId);
              void api.post(`/social/posts/${postId}/view`).catch(() => {});
            }
          }
        }
      },
      { threshold: [0.5] },
    );

    cards.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [posts, filter]);

  // Play only active video in Reels mode, pause others, respect prefers-reduced-motion
  useEffect(() => {
    if (filter !== 'reels') return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    videoRefs.current.forEach((video, idx) => {
      if (!video) return;
      const post = posts[idx];
      if (!post) return;
      const manuallyPaused = Boolean(pausedMap[post.id]);
      if (idx === activeIndex && !reducedMotion && !manuallyPaused) {
        video.play().catch(() => {});
      } else {
        video.pause();
      }
    });
  }, [activeIndex, pausedMap, posts, filter]);

  const scrollToReel = useCallback(
    (nextIdx: number) => {
      const clamped = Math.max(0, Math.min(posts.length - 1, nextIdx));
      const el = slideRefs.current[clamped];
      if (!el) return;
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
    },
    [posts.length],
  );

  // Laptop/desktop keyboard shortcuts for Reels
  useEffect(() => {
    if (filter !== 'reels' || posts.length === 0 || commentsPostId || productModalId || reportTargetId) {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        scrollToReel(activeIndex + 1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        scrollToReel(activeIndex - 1);
      } else if (e.key.toLowerCase() === 'm') {
        setMuted((m) => !m);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [filter, posts.length, activeIndex, scrollToReel, commentsPostId, productModalId, reportTargetId]);

  const togglePlay = (postId: string, idx: number) => {
    const vid = videoRefs.current[idx];
    if (!vid) return;
    if (vid.paused) {
      setPausedMap((prev) => ({ ...prev, [postId]: false }));
      vid.play().catch(() => {});
    } else {
      setPausedMap((prev) => ({ ...prev, [postId]: true }));
      vid.pause();
    }
  };

  const handleVideoMetadata = (postId: string, el: HTMLVideoElement) => {
    if (el.videoWidth > 0 && el.videoHeight > 0 && el.videoWidth > el.videoHeight * 1.05) {
      setLandscapeMap((prev) => (prev[postId] ? prev : { ...prev, [postId]: true }));
    }
  };

  const requireLogin = () => {
    showToast(tr('Amalni bajarish uchun avval tizimga kiring', 'Сначала войдите в аккаунт'), 'info');
  };

  const handleLike = async (post: FeedPost) => {
    if (!isAuthenticated) return requireLogin();
    try {
      const res = await api.post(`/social/posts/${post.id}/like`);
      setPosts((prev) =>
        prev.map((p) =>
          p.id === post.id
            ? { ...p, isLiked: res.data.data.liked, likeCount: res.data.data.likeCount }
            : p,
        ),
      );
    } catch (err) {
      showToast(getApiErrorMessage(err, tr('Layk bosib bo‘lmadi', 'Не удалось поставить лайк')), 'error');
    }
  };

  const handleSave = async (post: FeedPost) => {
    if (!isAuthenticated) return requireLogin();
    try {
      const res = await api.post(`/social/posts/${post.id}/save`);
      setPosts((prev) =>
        prev.map((p) => (p.id === post.id ? { ...p, isSaved: res.data.data.saved } : p)),
      );
      showToast(
        res.data.data.saved
          ? tr('Saqlanganlarga qo‘shildi', 'Сохранено в избранное')
          : tr('Saqlanganlardan olib tashlandi', 'Удалено из сохранённых'),
        'success',
      );
    } catch (err) {
      showToast(getApiErrorMessage(err, tr('Postni saqlab bo‘lmadi', 'Не удалось сохранить пост')), 'error');
    }
  };

  const handleFollow = async (post: FeedPost) => {
    if (!isAuthenticated) return requireLogin();
    try {
      const res = await api.post(`/social/stores/${post.store.id}/follow`);
      const following = res.data.data.following as boolean;
      setPosts((prev) =>
        prev.map((p) =>
          p.store.id === post.store.id
            ? {
                ...p,
                isFollowingStore: following,
                store: { ...p.store, followerCount: res.data.data.followerCount },
              }
            : p,
        ),
      );
    } catch (err) {
      showToast(getApiErrorMessage(err, tr('Obuna bo‘lib bo‘lmadi', 'Не удалось подписаться')), 'error');
    }
  };

  const handleShare = async (post: FeedPost) => {
    const shareUrl = `${window.location.origin}/store/${post.store.username}`;
    await navigator.clipboard?.writeText(shareUrl);
    showToast(tr('Havola nusxalandi!', 'Ссылка скопирована!'), 'success');
    try {
      const res = await api.post(`/social/posts/${post.id}/share`);
      setPosts((prev) =>
        prev.map((p) => (p.id === post.id ? { ...p, shareCount: res.data.data.shareCount } : p)),
      );
    } catch {
      // ignore
    }
  };

  const submitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTargetId) return;
    if (!isAuthenticated) return requireLogin();
    try {
      await api.post('/social/report', {
        targetType: 'POST',
        targetId: reportTargetId,
        reason: reportReason,
      });
      setReportTargetId(null);
      showToast(tr('Shikoyat moderatorlarga yuborildi', 'Жалоба отправлена модераторам'), 'success');
    } catch (err) {
      showToast(getApiErrorMessage(err, tr('Shikoyat yuborilmadi', 'Не удалось отправить жалобу')), 'error');
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Top Feed Mode Switcher */}
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1 rounded-2xl border border-theme bg-theme-surface p-1">
          {[
            { key: 'reels' as const, label: t('feed.reels') },
            { key: 'all' as const, label: t('feed.all') },
            { key: 'following' as const, label: t('feed.following') },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                filter === tab.key
                  ? 'btn-theme-primary'
                  : 'text-theme-muted hover:text-theme-primary'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {hasRole(ROLES.SELLER) && (
          <Link to="/seller/studio?new=video">
            <Button size="sm" variant="secondary">
              <PlusCircle className="h-4 w-4 text-theme-accent" />
              <span className="hidden sm:inline">{t('seller.quickUploadReel')}</span>
            </Button>
          </Link>
        )}
      </div>

      {loading && <Spinner label={t('common.loading')} />}
      {error && <ErrorBanner message={error} onRetry={() => void loadFeed(filter)} />}

      {!loading && !error && posts.length === 0 && (
        <div className="mx-auto max-w-lg py-6 w-full">
          <EmptyState
            icon={<Video className="h-6 w-6" />}
            title={
              filter === 'reels'
                ? tr('Hozircha Reels videolar yuklanmagan', 'Reels видео пока не загружены')
                : filter === 'following'
                  ? tr('Siz obuna bo‘lgan do‘konlarda hali post yo‘q', 'В ваших подписках пока нет постов')
                  : tr('Hozircha postlar yo‘q', 'Постов пока нет')
            }
            description={tr(
              'Sotuvchi panelidan birinchi 9:16 Reels videoni yoki mahsulot postini yuklang — shu zahoti bu yerda Instagram Reels kabi ko‘rinadi!',
              'Загрузите первое 9:16 Reels видео или пост из панели продавца — оно сразу появится здесь как Instagram Reels!',
            )}
            action={
              <div className="flex flex-wrap justify-center gap-2">
                {hasRole(ROLES.SELLER) ? (
                  <Link to="/seller/studio">
                    <Button>{t('seller.quickUploadReel')}</Button>
                  </Link>
                ) : (
                  <Link to="/login">
                    <Button>{t('auth.signIn')}</Button>
                  </Link>
                )}
                <Link to="/stores">
                  <Button variant="secondary">
                    <Store className="h-4 w-4" />
                    {t('nav.stores')}
                  </Button>
                </Link>
              </div>
            }
          />
        </div>
      )}

      {/* MODE 1: REELS VERTICAL SNAP VIEW (Phone edge-to-edge, Laptop compact 9:16, Desktop cinema 9:16 + left comments panel) */}
      {!loading && !error && posts.length > 0 && filter === 'reels' && (
        <div className="relative flex items-stretch justify-center gap-5">
          {isDesktopLayout && commentsPostId && (
            <aside
              aria-label={t('feed.comments')}
              className="hidden lg:flex w-[380px] xl:w-[430px] shrink-0 h-[calc(100dvh-140px)] xl:max-h-[860px] flex-col rounded-2xl border border-theme bg-theme-surface shadow-xl overflow-hidden"
            >
              <CommentsPanel
                postId={commentsPostId}
                active={Boolean(commentsPostId)}
                variant="sidebar"
                onClose={() => setCommentsPostId(null)}
                onCommentAdded={(pid) =>
                  setPosts((prev) =>
                    prev.map((p) => (p.id === pid ? { ...p, commentCount: p.commentCount + 1 } : p)),
                  )
                }
              />
            </aside>
          )}

          <div
            ref={scrollerRef}
            tabIndex={0}
            aria-label="Reels vertical feed"
            className={`reels-scroller h-[calc(100dvh-176px)] min-h-[430px] md:h-[calc(100dvh-140px)] xl:max-h-[860px] overflow-y-auto ${
              isDesktopLayout && commentsPostId ? 'w-auto' : 'w-full'
            }`}
          >
            {posts.map((post, idx) => {
              const isPaused = Boolean(pausedMap[post.id]);
              const isVideoPost = Boolean(post.video?.videoUrl);
              const isLandscape = Boolean(landscapeMap[post.id]);

              return (
                <div
                  key={post.id}
                  ref={(el) => {
                    slideRefs.current[idx] = el;
                  }}
                  data-index={idx}
                  className="reel-slide h-full w-full flex items-center justify-center md:gap-4 xl:gap-6 py-0.5 md:py-1"
                >
                  {/* Responsive 9:16 Frame: Phone full-width, Laptop height-fitted 9:16, Desktop up to 484px wide */}
                  <div className="relative h-full w-full max-w-[440px] md:w-auto md:aspect-[9/16] md:max-w-[480px] rounded-2xl overflow-hidden bg-black shadow-xl flex items-center justify-center">
                    {isVideoPost ? (
                      <>
                        <video
                          ref={(el) => {
                            videoRefs.current[idx] = el;
                          }}
                          src={post.video!.videoUrl}
                          poster={post.video!.thumbnailUrl ?? undefined}
                          width={360}
                          height={640}
                          loop
                          muted={muted}
                          playsInline
                          preload="metadata"
                          {...(idx > 0 ? ({ loading: 'lazy' } as Record<string, string>) : {})}
                          onLoadedMetadata={(e) => handleVideoMetadata(post.id, e.currentTarget)}
                          onClick={() => togglePlay(post.id, idx)}
                          className={`h-full w-full cursor-pointer ${
                            isLandscape ? 'object-contain' : 'object-cover'
                          }`}
                        />

                        {isPaused && (
                          <button
                            type="button"
                            onClick={() => togglePlay(post.id, idx)}
                            aria-label="Play video"
                            className="absolute inset-0 m-auto flex h-16 w-16 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-xs cursor-pointer"
                          >
                            <Play className="h-8 w-8 fill-white ml-1" />
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => setMuted((m) => !m)}
                          aria-label={muted ? 'Unmute video' : 'Mute video'}
                          className="absolute top-3 right-3 z-20 flex h-9 w-9 items-center justify-center rounded-full bg-black/50 text-white hover:bg-black/75 cursor-pointer"
                        >
                          {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                        </button>
                      </>
                    ) : post.mediaUrls.length > 0 ? (
                      <MediaCarousel
                        images={post.mediaUrls}
                        altPrefix={post.store.name}
                        aspectClass="h-full w-full"
                      />
                    ) : (
                      <div className="p-8 text-center text-white space-y-3">
                        <span className="inline-block rounded-full bg-white/10 px-3 py-1 text-xs">
                          {post.type}
                        </span>
                        <p className="text-base font-medium leading-relaxed">{post.caption}</p>
                      </div>
                    )}

                    {/* Bottom-Left Overlay: padded cleanly away from mobile action rail */}
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-3.5 sm:p-4 pr-16 md:pr-4 text-white space-y-2 z-10">
                      <div className="pointer-events-auto flex items-center gap-2.5">
                        <Link
                          to={`/store/${post.store.username}`}
                          className="flex items-center gap-2 min-w-0"
                        >
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-[#263C32] font-bold text-sm">
                            {post.store.name.charAt(0)}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1">
                              <span className="font-semibold text-sm truncate">
                                {post.store.username}
                              </span>
                              {post.store.isVerified && <VerifiedBadge />}
                            </div>
                          </div>
                        </Link>

                        <button
                          type="button"
                          onClick={() => void handleFollow(post)}
                          className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                            post.isFollowingStore
                              ? 'bg-white/20 text-white'
                              : 'bg-white text-[#263C32] hover:bg-neutral-200'
                          }`}
                        >
                          {post.isFollowingStore ? t('common.following') : t('common.follow')}
                        </button>
                      </div>

                      {post.caption && (
                        <p className="pointer-events-auto text-xs sm:text-sm text-neutral-100 line-clamp-2">
                          {post.caption}{' '}
                          {post.hashtags.map((tag) => (
                            <span key={tag} className="text-[#B9A77D] font-medium">
                              #{tag}{' '}
                            </span>
                          ))}
                        </p>
                      )}

                      {post.product && (
                        <button
                          type="button"
                          onClick={() => setProductModalId(post.product!.id)}
                          className="pointer-events-auto w-full flex items-center justify-between gap-2.5 rounded-xl bg-white/95 px-3 py-2 text-left text-[#263C32] shadow-md hover:bg-white cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {post.product.images[0]?.url ? (
                              <img
                                src={post.product.images[0].url}
                                alt={post.product.title}
                                className="h-9 w-9 rounded-lg object-cover shrink-0"
                              />
                            ) : (
                              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#F3EFE5] shrink-0">
                                <ShoppingBag className="h-4 w-4 text-[#263C32]" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="text-xs font-semibold truncate">{post.product.title}</p>
                              <p className="text-xs font-bold text-[#263C32]">
                                {formatUZS(
                                  post.product.discountUzs ?? post.product.priceUzs,
                                  locale,
                                )}
                              </p>
                            </div>
                          </div>
                          <span className="rounded-lg bg-[#263C32] px-2.5 py-1 text-[11px] font-semibold text-[#F3EFE5] shrink-0">
                            {t('feed.viewProduct')}
                          </span>
                        </button>
                      )}
                    </div>

                    {/* Mobile Floating Right-Side Action Rail (lifted above product pill) */}
                    <div
                      className={`md:hidden absolute right-2.5 z-20 flex flex-col items-center gap-3.5 text-white ${
                        post.product ? 'bottom-36' : 'bottom-20'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => void handleLike(post)}
                        aria-label="Like post"
                        className="flex flex-col items-center gap-0.5 cursor-pointer"
                      >
                        <Heart
                          className={`h-7 w-7 drop-shadow ${
                            post.isLiked ? 'fill-red-500 text-red-500' : 'text-white'
                          }`}
                        />
                        <span className="text-[11px] font-semibold">
                          {formatCompactNumber(post.likeCount)}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setCommentsPostId((prev) =>
                            isDesktopLayout && prev === post.id ? null : post.id,
                          )
                        }
                        aria-label="Comments"
                        className="flex flex-col items-center gap-0.5 cursor-pointer"
                      >
                        <MessageCircle className="h-7 w-7 drop-shadow" />
                        <span className="text-[11px] font-semibold">
                          {formatCompactNumber(post.commentCount)}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleShare(post)}
                        aria-label="Share post"
                        className="flex flex-col items-center gap-0.5 cursor-pointer"
                      >
                        <Share2 className="h-6 w-6 drop-shadow" />
                        <span className="text-[11px] font-semibold">
                          {formatCompactNumber(post.shareCount)}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleSave(post)}
                        aria-label="Save post"
                        className="flex flex-col items-center gap-0.5 cursor-pointer"
                      >
                        <Bookmark
                          className={`h-6 w-6 drop-shadow ${
                            post.isSaved ? 'fill-white text-white' : 'text-white'
                          }`}
                        />
                      </button>

                      <button
                        type="button"
                        onClick={() => setReportTargetId(post.id)}
                        aria-label="Report post"
                        className="flex flex-col items-center gap-0.5 cursor-pointer opacity-80"
                      >
                        <Flag className="h-5 w-5 drop-shadow" />
                      </button>
                    </div>
                  </div>

                  {/* Laptop & Desktop Action Rail Outside 9:16 Frame */}
                  <div className="hidden md:flex flex-col items-center justify-end h-full pb-4 gap-4 text-theme-primary">
                    <button
                      type="button"
                      onClick={() => void handleLike(post)}
                      aria-label="Like post"
                      className="flex flex-col items-center gap-1 group cursor-pointer"
                    >
                      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-theme-surface border border-theme shadow-xs group-hover:bg-theme-muted">
                        <Heart
                          className={`h-5 w-5 ${
                            post.isLiked ? 'fill-red-500 text-red-500' : 'text-theme-primary'
                          }`}
                        />
                      </span>
                      <span className="text-xs font-semibold">
                        {formatCompactNumber(post.likeCount)}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setCommentsPostId((prev) =>
                          isDesktopLayout && prev === post.id ? null : post.id,
                        )
                      }
                      aria-label="Comments"
                      className="flex flex-col items-center gap-1 group cursor-pointer"
                    >
                      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-theme-surface border border-theme shadow-xs group-hover:bg-theme-muted">
                        <MessageCircle className="h-5 w-5 text-theme-primary" />
                      </span>
                      <span className="text-xs font-semibold">
                        {formatCompactNumber(post.commentCount)}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleShare(post)}
                      aria-label="Share post"
                      className="flex flex-col items-center gap-1 group cursor-pointer"
                    >
                      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-theme-surface border border-theme shadow-xs group-hover:bg-theme-muted">
                        <Share2 className="h-5 w-5 text-theme-primary" />
                      </span>
                      <span className="text-xs font-semibold">
                        {formatCompactNumber(post.shareCount)}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleSave(post)}
                      aria-label="Save post"
                      className="flex flex-col items-center gap-1 group cursor-pointer"
                    >
                      <span
                        className={`flex h-11 w-11 items-center justify-center rounded-full border shadow-xs ${
                          post.isSaved
                            ? 'btn-theme-primary border-transparent'
                            : 'bg-theme-surface border-theme text-theme-primary group-hover:bg-theme-muted'
                        }`}
                      >
                        <Bookmark className={`h-5 w-5 ${post.isSaved ? 'fill-current' : ''}`} />
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setReportTargetId(post.id)}
                      aria-label="Report post"
                      className="flex flex-col items-center gap-1 group cursor-pointer"
                    >
                      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-theme-surface border border-theme shadow-xs group-hover:bg-theme-muted">
                        <Flag className="h-4 w-4 text-theme-muted" />
                      </span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Laptop & Desktop Up / Down Reel Navigation Arrows */}
          {posts.length > 1 && (
            <div className="hidden md:flex flex-col gap-2 absolute right-2 lg:right-6 top-1/2 -translate-y-1/2 z-20">
              <button
                type="button"
                aria-label="Previous reel"
                disabled={activeIndex === 0}
                onClick={() => scrollToReel(activeIndex - 1)}
                className="flex h-10 w-10 xl:h-11 xl:w-11 items-center justify-center rounded-full border border-theme bg-theme-surface text-theme-primary shadow-sm hover:bg-theme-muted disabled:opacity-40 cursor-pointer"
              >
                <ChevronUp className="h-5 w-5" />
              </button>
              <button
                type="button"
                aria-label="Next reel"
                disabled={activeIndex >= posts.length - 1}
                onClick={() => scrollToReel(activeIndex + 1)}
                className="flex h-10 w-10 xl:h-11 xl:w-11 items-center justify-center rounded-full border border-theme bg-theme-surface text-theme-primary shadow-sm hover:bg-theme-muted disabled:opacity-40 cursor-pointer"
              >
                <ChevronDown className="h-5 w-5" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* MODE 2: RESPONSIVE POST FEED GRID FOR ALL POSTS & FOLLOWING (1 col Phone, 2 col Laptop, 3 col Desktop) */}
      {!loading && !error && posts.length > 0 && filter !== 'reels' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {posts.map((post) => (
            <div key={post.id} data-feed-post-id={post.id}>
            <Card className="overflow-hidden flex flex-col justify-between h-full">
              <div>
                {/* Store Header */}
                <div className="flex items-center justify-between gap-3 p-3.5 border-b border-theme">
                  <Link
                    to={`/store/${post.store.username}`}
                    className="flex items-center gap-2.5 min-w-0"
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full btn-theme-primary font-bold text-xs">
                      {post.store.name.charAt(0)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-sm text-theme-primary truncate">
                          {post.store.name}
                        </span>
                        {post.store.isVerified && <VerifiedBadge />}
                      </div>
                      <p className="text-xs text-theme-muted">@{post.store.username}</p>
                    </div>
                  </Link>
                  <button
                    type="button"
                    onClick={() => void handleFollow(post)}
                    className={`rounded-xl px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                      post.isFollowingStore
                        ? 'bg-theme-muted text-theme-primary'
                        : 'btn-theme-primary'
                    }`}
                  >
                    {post.isFollowingStore ? t('common.following') : t('common.follow')}
                  </button>
                </div>

                {/* Adaptive 4:5 / Video Media Box */}
                <div className="relative aspect-[4/5] w-full bg-black overflow-hidden flex items-center justify-center">
                  {post.video?.videoUrl ? (
                    <video
                      src={post.video.videoUrl}
                      poster={post.video.thumbnailUrl ?? undefined}
                      controls
                      playsInline
                      preload="metadata"
                      {...({ loading: 'lazy' } as Record<string, string>)}
                      width={400}
                      height={500}
                      className="h-full w-full object-contain"
                    />
                  ) : post.mediaUrls.length > 0 ? (
                    <MediaCarousel
                      images={post.mediaUrls}
                      altPrefix={post.store.name}
                      aspectClass="h-full w-full"
                    />
                  ) : (
                    <div className="p-6 text-center text-white space-y-2">
                      <Badge tone="charcoal">{post.type}</Badge>
                      <p className="text-sm leading-relaxed">{post.caption}</p>
                    </div>
                  )}
                </div>

                {/* Caption + Hashtags */}
                {(post.caption || post.hashtags.length > 0) && (
                  <div className="px-4 pt-3 text-sm text-theme-primary space-y-1">
                    {post.caption && <p className="line-clamp-3">{post.caption}</p>}
                    {post.hashtags.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 text-xs text-theme-accent font-medium">
                        {post.hashtags.map((tag) => (
                          <span key={tag}>#{tag}</span>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Tagged Product */}
                {post.product && (
                  <button
                    type="button"
                    onClick={() => setProductModalId(post.product!.id)}
                    className="mt-3 mx-4 w-[calc(100%-2rem)] flex items-center justify-between gap-2.5 rounded-xl border border-theme bg-theme-muted/50 px-3 py-2 text-left hover:bg-theme-muted transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {post.product.images[0]?.url ? (
                        <img
                          src={post.product.images[0].url}
                          alt={post.product.title}
                          className="h-9 w-9 rounded-lg object-cover shrink-0"
                        />
                      ) : (
                        <ShoppingBag className="h-5 w-5 text-theme-accent shrink-0" />
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-theme-primary truncate">
                          {post.product.title}
                        </p>
                        <p className="text-xs font-bold text-theme-accent">
                          {formatUZS(post.product.discountUzs ?? post.product.priceUzs, locale)}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-theme-accent shrink-0">
                      {t('feed.viewProduct')} →
                    </span>
                  </button>
                )}
              </div>

              {/* Action Footer */}
              <div className="flex items-center justify-between px-4 py-3 mt-3 border-t border-theme text-theme-muted">
                <div className="flex items-center gap-4">
                  <button
                    type="button"
                    onClick={() => void handleLike(post)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold hover:text-theme-primary cursor-pointer"
                  >
                    <Heart
                      className={`h-4 w-4 ${post.isLiked ? 'fill-red-500 text-red-500' : ''}`}
                    />
                    <span>{post.likeCount}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCommentsPostId(post.id)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold hover:text-theme-primary cursor-pointer"
                  >
                    <MessageCircle className="h-4 w-4" />
                    <span>{post.commentCount}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleShare(post)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold hover:text-theme-primary cursor-pointer"
                  >
                    <Share2 className="h-4 w-4" />
                    <span>{post.shareCount}</span>
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleSave(post)}
                    aria-label="Save post"
                    className="p-1 hover:text-theme-primary cursor-pointer"
                  >
                    <Bookmark className={`h-4 w-4 ${post.isSaved ? 'fill-current text-theme-accent' : ''}`} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setReportTargetId(post.id)}
                    aria-label="Report post"
                    className="p-1 hover:text-theme-primary cursor-pointer"
                  >
                    <Flag className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </Card>
            </div>
          ))}
        </div>
      )}

      <CommentsModal
        postId={commentsPostId}
        open={Boolean(commentsPostId) && (!isDesktopLayout || filter !== 'reels')}
        onClose={() => setCommentsPostId(null)}
        onCommentAdded={(pid) =>
          setPosts((prev) =>
            prev.map((p) => (p.id === pid ? { ...p, commentCount: p.commentCount + 1 } : p)),
          )
        }
      />

      <ProductDetailModal
        productId={productModalId}
        open={Boolean(productModalId)}
        onClose={() => setProductModalId(null)}
      />

      <Modal
        open={Boolean(reportTargetId)}
        onClose={() => setReportTargetId(null)}
        title={tr('Kontent ustidan shikoyat', 'Пожаловаться на контент')}
      >
        <form onSubmit={submitReport} className="space-y-4">
          <label htmlFor="report-reason" className="block text-sm font-medium text-theme-primary">
            {tr('Sabab', 'Причина')}
          </label>
          <select
            id="report-reason"
            value={reportReason}
            onChange={(e) => setReportReason(e.target.value)}
            className="w-full min-h-11 rounded-xl border border-theme px-3"
          >
            <option value="Nomunosib kontent">{tr('Nomunosib kontent', 'Неприемлемый контент')}</option>
            <option value="Soxta yoki qalbaki mahsulot">{tr('Soxta yoki qalbaki mahsulot', 'Поддельный товар')}</option>
            <option value="Chalg‘ituvchi narx yoki spam">{tr('Chalg‘ituvchi narx yoki spam', 'Вводящая в заблуждение цена или спам')}</option>
            <option value="Taqiqlangan mahsulot">{tr('Taqiqlangan mahsulot', 'Запрещённый товар')}</option>
          </select>
          <Button type="submit" variant="danger" className="w-full">
            {tr('Shikoyat yuborish', 'Отправить жалобу')}
          </Button>
        </form>
      </Modal>
    </div>
  );
}
