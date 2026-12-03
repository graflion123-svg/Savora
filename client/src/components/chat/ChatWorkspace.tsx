import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { io, type Socket } from 'socket.io-client';
import {
  ArrowLeft,
  ImagePlus,
  MessageCircle,
  Plus,
  Search,
  Send,
  ShoppingBag,
  Store,
  X,
} from 'lucide-react';
import { api, getApiErrorMessage, tokenStorage } from '../../lib/api';
import { formatDateTime, formatUZS } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useI18n } from '../../i18n/I18nContext';
import { Modal } from '../ui/Modal';
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Spinner,
  VerifiedBadge,
} from '../ui/Primitives';

export interface ChatProductPreview {
  id: string;
  title: string;
  priceUzs: number;
  discountUzs: number | null;
  imageUrl?: string | null;
}

export interface ChatMessageDTO {
  id: string;
  conversationId: string;
  senderId: string;
  type: string;
  body: string | null;
  mediaUrl: string | null;
  productId: string | null;
  readAt: string | null;
  createdAt: string;
  sender: {
    id: string;
    fullName: string;
    username: string;
    avatarUrl?: string | null;
  };
  product?: ChatProductPreview | null;
}

export interface ChatConversationDTO {
  id: string;
  customerId: string;
  storeId: string;
  customerUnread: number;
  sellerUnread: number;
  lastMessageAt: string | null;
  customer: {
    id: string;
    fullName: string;
    username: string;
    avatarUrl?: string | null;
  };
  store: {
    id: string;
    name: string;
    username: string;
    logoUrl: string | null;
    isVerified: boolean;
  };
  messages: ChatMessageDTO[];
}

interface StoreOption {
  id: string;
  name: string;
  username: string;
  region: string;
  isVerified: boolean;
}

export function ChatWorkspace({ mode }: { mode: 'customer' | 'seller' }) {
  const { user, isAuthenticated } = useAuth();
  const { showToast } = useToast();
  const { locale, t, tr } = useI18n();
  const [searchParams, setSearchParams] = useSearchParams();

  const [conversations, setConversations] = useState<ChatConversationDTO[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessageDTO[]>([]);
  const [search, setSearch] = useState('');

  const [loadingConvos, setLoadingConvos] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [draftBody, setDraftBody] = useState('');
  const [pendingMediaUrl, setPendingMediaUrl] = useState<string | null>(null);
  const [pendingProductId, setPendingProductId] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [sending, setSending] = useState(false);

  // Store picker modal for customers starting a new chat
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [storeOptions, setStoreOptions] = useState<StoreOption[]>([]);
  const [storesLoading, setStoresLoading] = useState(false);
  const [storeSearch, setStoreSearch] = useState('');

  const socketRef = useRef<Socket | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const activeIdRef = useRef<string | null>(null);

  useEffect(() => {
    activeIdRef.current = activeId;
  }, [activeId]);

  useEffect(() => {
    if (mode !== 'seller') return;
    const total = conversations.reduce((sum, c) => sum + (c.sellerUnread ?? 0), 0);
    window.dispatchEvent(new CustomEvent('savat:seller-unread', { detail: total }));
  }, [conversations, mode]);

  const scrollToBottom = useCallback(() => {
    requestAnimationFrame(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    });
  }, []);

  const loadConversations = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoadingConvos(true);
    setError(null);
    try {
      const res = await api.get('/chat/conversations', { params: { scope: mode } });
      const list = res.data.data as ChatConversationDTO[];
      setConversations(list);
      if (!activeIdRef.current && list.length > 0 && window.innerWidth >= 768) {
        setActiveId(list[0].id);
      }
    } catch (err) {
      setError(getApiErrorMessage(err, tr('Suhbatlarni yuklab bo‘lmadi', 'Не удалось загрузить чаты')));
    } finally {
      setLoadingConvos(false);
    }
  }, [isAuthenticated, mode, tr]);

  const loadMessages = useCallback(
    async (conversationId: string) => {
      setLoadingMessages(true);
      try {
        const res = await api.get(`/chat/conversations/${conversationId}/messages`, {
          params: { scope: mode },
        });
        setMessages(res.data.data as ChatMessageDTO[]);
        setConversations((prev) =>
          prev.map((c) =>
            c.id === conversationId
              ? {
                  ...c,
                  ...(mode === 'seller' ? { sellerUnread: 0 } : { customerUnread: 0 }),
                }
              : c,
          ),
        );
        scrollToBottom();
      } catch (err) {
        showToast(getApiErrorMessage(err, tr('Xabarlarni yuklab bo‘lmadi', 'Не удалось загрузить сообщения')), 'error');
      } finally {
        setLoadingMessages(false);
      }
    },
    [mode, scrollToBottom, showToast, tr],
  );

  useEffect(() => {
    void loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    if (!activeId) {
      setMessages([]);
      return;
    }
    void loadMessages(activeId);
  }, [activeId, loadMessages]);

  // Open conversation directly from URL params (?store=username&product=productId)
  useEffect(() => {
    if (mode !== 'customer' || !isAuthenticated) return;
    const storeParam = searchParams.get('store');
    const productParam = searchParams.get('product');
    if (!storeParam) return;

    let cancelled = false;
    (async () => {
      try {
        const res = await api.post('/chat/conversations', { storeUsername: storeParam });
        if (cancelled) return;
        const convo = res.data.data as ChatConversationDTO;
        setConversations((prev) => {
          const exists = prev.some((c) => c.id === convo.id);
          return exists ? prev : [convo, ...prev];
        });
        setActiveId(convo.id);
        if (productParam) {
          setPendingProductId(productParam);
        }
        setSearchParams({}, { replace: true });
      } catch (err) {
        if (!cancelled) {
          showToast(getApiErrorMessage(err, tr('Chatni ochib bo‘lmadi', 'Не удалось открыть чат')), 'error');
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, mode, searchParams, setSearchParams, showToast, tr]);

  // Real-time Socket.IO subscription
  useEffect(() => {
    if (!isAuthenticated) return;
    const token = tokenStorage.getAccess();
    if (!token) return;

    const socket = io('/', {
      auth: { token },
      transports: ['websocket', 'polling'],
    });
    socketRef.current = socket;

    socket.on(
      'chat:message',
      (payload: { conversationId: string; message: ChatMessageDTO }) => {
        const { conversationId, message } = payload;

        if (activeIdRef.current === conversationId) {
          setMessages((prev) =>
            prev.some((m) => m.id === message.id) ? prev : [...prev, message],
          );
          scrollToBottom();
          // Clear unread on server if receiving from other side while open
          if (message.senderId !== user?.id) {
            void api
              .get(`/chat/conversations/${conversationId}/messages`, {
                params: { scope: mode },
              })
              .catch(() => {});
          }
        }

        setConversations((prev) => {
          const idx = prev.findIndex((c) => c.id === conversationId);
          if (idx === -1) {
            void loadConversations();
            return prev;
          }
          const existing = prev[idx];
          const isIncoming = message.senderId !== user?.id;
          const isCurrentlyOpen = activeIdRef.current === conversationId;
          const updated: ChatConversationDTO = {
            ...existing,
            lastMessageAt: message.createdAt,
            messages: [message],
            customerUnread:
              mode === 'customer' && isIncoming && !isCurrentlyOpen
                ? existing.customerUnread + 1
                : isCurrentlyOpen && mode === 'customer'
                  ? 0
                  : existing.customerUnread,
            sellerUnread:
              mode === 'seller' && isIncoming && !isCurrentlyOpen
                ? existing.sellerUnread + 1
                : isCurrentlyOpen && mode === 'seller'
                  ? 0
                  : existing.sellerUnread,
          };
          const others = prev.filter((c) => c.id !== conversationId);
          return [updated, ...others];
        });
      },
    );

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [isAuthenticated, loadConversations, mode, scrollToBottom, user?.id]);

  const handleOpenNewChatPicker = async () => {
    setNewChatOpen(true);
    setStoresLoading(true);
    try {
      const res = await api.get('/catalog/stores', { params: { sort: 'popular', limit: 30 } });
      setStoreOptions(res.data.data.items);
    } catch (err) {
      showToast(getApiErrorMessage(err, tr('Do‘konlarni yuklab bo‘lmadi', 'Не удалось загрузить магазины')), 'error');
    } finally {
      setStoresLoading(false);
    }
  };

  const handleStartChatWithStore = async (storeId: string) => {
    try {
      const res = await api.post('/chat/conversations', { storeId });
      const convo = res.data.data as ChatConversationDTO;
      setConversations((prev) => {
        const exists = prev.some((c) => c.id === convo.id);
        return exists ? prev : [convo, ...prev];
      });
      setActiveId(convo.id);
      setNewChatOpen(false);
    } catch (err) {
      showToast(getApiErrorMessage(err, tr('Chatni boshlab bo‘lmadi', 'Не удалось начать чат')), 'error');
    }
  };

  const handleImageUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadingImage(true);
    try {
      const formData = new FormData();
      formData.append('files', files[0]);
      const res = await api.post('/media/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const uploaded = res.data.data as { url: string; kind: 'IMAGE' | 'VIDEO' }[];
      const img = uploaded.find((u) => u.kind === 'IMAGE');
      if (!img) {
        showToast(tr('Iltimos rasm faylini tanlang', 'Выберите изображение'), 'error');
      } else {
        setPendingMediaUrl(img.url);
      }
    } catch (err) {
      showToast(getApiErrorMessage(err, tr('Rasm yuklanmadi', 'Ошибка загрузки фото')), 'error');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!activeId || sending) return;
    if (!draftBody.trim() && !pendingMediaUrl && !pendingProductId) return;

    setSending(true);
    try {
      const res = await api.post(
        `/chat/conversations/${activeId}/messages`,
        {
          body: draftBody.trim() || null,
          mediaUrl: pendingMediaUrl,
          productId: pendingProductId,
        },
        { params: { scope: mode } },
      );
      const created = res.data.data as ChatMessageDTO;
      setMessages((prev) =>
        prev.some((m) => m.id === created.id) ? prev : [...prev, created],
      );
      setDraftBody('');
      setPendingMediaUrl(null);
      setPendingProductId(null);
      setConversations((prev) => {
        const idx = prev.findIndex((c) => c.id === activeId);
        if (idx === -1) return prev;
        const updated: ChatConversationDTO = {
          ...prev[idx],
          lastMessageAt: created.createdAt,
          messages: [created],
        };
        return [updated, ...prev.filter((c) => c.id !== activeId)];
      });
      scrollToBottom();
    } catch (err) {
      showToast(getApiErrorMessage(err, tr('Xabar yuborilmadi', 'Не удалось отправить сообщение')), 'error');
    } finally {
      setSending(false);
    }
  };

  const activeConvo = useMemo(
    () => conversations.find((c) => c.id === activeId) ?? null,
    [activeId, conversations],
  );

  const filteredConvos = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) => {
      if (mode === 'seller') {
        return (
          c.customer.fullName.toLowerCase().includes(q) ||
          c.customer.username.toLowerCase().includes(q)
        );
      }
      return (
        c.store.name.toLowerCase().includes(q) ||
        c.store.username.toLowerCase().includes(q)
      );
    });
  }, [conversations, mode, search]);

  const filteredStoreOptions = useMemo(() => {
    const q = storeSearch.trim().toLowerCase();
    if (!q) return storeOptions;
    return storeOptions.filter(
      (s) => s.name.toLowerCase().includes(q) || s.username.toLowerCase().includes(q),
    );
  }, [storeOptions, storeSearch]);

  if (loadingConvos) return <Spinner label={t('common.loading')} />;
  if (error) return <ErrorBanner message={error} onRetry={() => void loadConversations()} />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-theme-primary">
            {mode === 'seller' ? t('seller.nav.messages') : t('nav.chats')}
          </h1>
          <p className="text-sm text-theme-muted">
            {mode === 'seller'
              ? tr('Xaridorlar bilan jonli yozishmalar.', 'Живые диалоги с покупателями.')
              : tr('Do‘konlar bilan jonli shaxsiy yozishmalar.', 'Личные сообщения с магазинами в реальном времени.')}
          </p>
        </div>

        {mode === 'customer' && (
          <Button size="sm" onClick={() => void handleOpenNewChatPicker()}>
            <Plus className="h-4 w-4" />
            <span>{tr('Yangi chat', 'Новый чат')}</span>
          </Button>
        )}
      </div>

      <Card
        className={`overflow-hidden grid grid-cols-1 md:grid-cols-12 ${
          mode === 'seller'
            ? 'h-[calc(100dvh-10.5rem)] min-h-[580px] max-h-[86dvh]'
            : 'h-[calc(100dvh-12rem)] min-h-[500px] max-h-[80dvh]'
        }`}
      >
        {/* Left: Conversation List */}
        <div
          className={`md:col-span-4 lg:col-span-3 border-b md:border-b-0 md:border-r border-theme flex flex-col min-h-0 ${
            activeConvo ? 'hidden md:flex' : 'flex'
          }`}
        >
          <div className="p-3 border-b border-theme">
            <div className="relative">
              <Search
                className="h-4 w-4 text-theme-muted pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={tr('Suhbatlarni qidirish...', 'Поиск чатов...')}
                className="w-full min-h-10 rounded-xl border border-theme bg-theme-canvas/60 text-theme-primary placeholder:text-theme-muted pl-9 pr-3 text-sm focus:outline-none"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-theme">
            {filteredConvos.length === 0 ? (
              <div className="p-6 text-center space-y-3 text-theme-muted">
                <MessageCircle className="h-8 w-8 mx-auto opacity-60" />
                <p className="text-sm">
                  {tr('Hozircha suhbatlar yo‘q', 'Пока нет чатов')}
                </p>
                {mode === 'customer' && (
                  <Button size="sm" variant="secondary" onClick={() => void handleOpenNewChatPicker()}>
                    <Store className="h-4 w-4" />
                    <span>{tr('Do‘kon tanlash', 'Выбрать магазин')}</span>
                  </Button>
                )}
              </div>
            ) : (
              filteredConvos.map((c) => {
                const isSelected = c.id === activeId;
                const unread = mode === 'seller' ? c.sellerUnread : c.customerUnread;
                const title = mode === 'seller' ? c.customer.fullName : c.store.name;
                const subtitle =
                  c.messages[0]?.body ||
                  (c.messages[0]?.mediaUrl
                    ? tr('Rasm yuborildi', 'Отправлено фото')
                    : c.messages[0]?.product
                      ? c.messages[0].product.title
                      : tr('Suhbat boshlandi', 'Чат начат'));

                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setActiveId(c.id)}
                    className={`w-full text-left p-3.5 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                      isSelected ? 'bg-theme-muted' : 'hover:bg-theme-muted/45'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full btn-theme-primary font-semibold text-sm">
                        {title.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-sm text-theme-primary truncate">
                            {title}
                          </span>
                          {mode === 'customer' && c.store.isVerified && <VerifiedBadge />}
                        </div>
                        <p className="text-xs text-theme-muted truncate">{subtitle}</p>
                      </div>
                    </div>

                    <div className="text-right shrink-0 flex flex-col items-end gap-1">
                      {c.lastMessageAt && (
                        <span className="text-[11px] text-theme-muted">
                          {formatDateTime(c.lastMessageAt, locale)}
                        </span>
                      )}
                      {unread > 0 && (
                        <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full btn-theme-primary px-1.5 text-[11px] font-bold">
                          {unread}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Active Thread & Composer */}
        <div
          className={`md:col-span-8 lg:col-span-9 flex flex-col min-h-0 ${
            activeConvo ? 'flex' : 'hidden md:flex'
          }`}
        >
          {!activeConvo ? (
            <div className="flex-1 flex items-center justify-center p-8">
              <EmptyState
                icon={<MessageCircle className="h-7 w-7" />}
                title={tr('Suhbatni tanlang', 'Выберите чат')}
                description={
                  mode === 'customer'
                    ? tr(
                        'Chap tomondagi suhbatni oching yoki yangi do‘kon bilan yozishishni boshlang.',
                        'Откройте диалог слева или начните новый чат с магазином.',
                      )
                    : tr(
                        'Xaridorga javob berish uchun chap tomondagi suhbatni tanlang.',
                        'Выберите диалог слева, чтобы ответить покупателю.',
                      )
                }
                action={
                  mode === 'customer' ? (
                    <Button size="sm" onClick={() => void handleOpenNewChatPicker()}>
                      <Plus className="h-4 w-4" />
                      <span>{tr('Yangi chat', 'Новый чат')}</span>
                    </Button>
                  ) : undefined
                }
              />
            </div>
          ) : (
            <>
              {/* Thread Header */}
              <div className="px-5 py-3.5 border-b border-theme flex items-center justify-between gap-3 bg-theme-surface">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => setActiveId(null)}
                    aria-label={tr('Orqaga', 'Назад')}
                    className="md:hidden rounded-lg p-1.5 text-theme-primary hover:bg-theme-muted cursor-pointer"
                  >
                    <ArrowLeft className="h-5 w-5" />
                  </button>
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full btn-theme-primary font-bold text-sm">
                    {(mode === 'seller' ? activeConvo.customer.fullName : activeConvo.store.name)
                      .charAt(0)
                      .toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      {mode === 'customer' ? (
                        <Link
                          to={`/store/${activeConvo.store.username}`}
                          className="font-semibold text-base text-theme-primary hover:underline truncate"
                        >
                          {activeConvo.store.name}
                        </Link>
                      ) : (
                        <span className="font-semibold text-base text-theme-primary truncate">
                          {activeConvo.customer.fullName}
                        </span>
                      )}
                      {mode === 'customer' && activeConvo.store.isVerified && <VerifiedBadge />}
                    </div>
                    <p className="text-xs text-theme-muted truncate">
                      @{mode === 'seller' ? activeConvo.customer.username : activeConvo.store.username}
                    </p>
                  </div>
                </div>
              </div>

              {/* Message Feed */}
              <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3.5 bg-theme-canvas/45">
                {loadingMessages ? (
                  <Spinner label={t('common.loading')} />
                ) : messages.length === 0 ? (
                  <p className="py-12 text-center text-sm text-theme-muted">
                    {tr('Birinchi xabarni yozing!', 'Напишите первое сообщение!')}
                  </p>
                ) : (
                  messages.map((m) => {
                    const isMine = m.senderId === user?.id;
                    return (
                      <div
                        key={m.id}
                        className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[84%] sm:max-w-[74%] rounded-2xl px-4 py-3 text-[15px] space-y-2 shadow-xs ${
                            isMine
                              ? 'btn-theme-primary rounded-br-sm'
                              : 'bg-theme-surface border border-theme text-theme-primary rounded-bl-sm'
                          }`}
                        >
                          {!isMine && (
                            <p className="text-[11px] font-semibold opacity-75">
                              {m.sender.fullName}
                            </p>
                          )}

                          {m.product && (
                            <div className="rounded-xl bg-black/10 p-2 flex items-center gap-2.5">
                              {m.product.imageUrl ? (
                                <img
                                  src={m.product.imageUrl}
                                  alt={m.product.title}
                                  className="h-10 w-10 rounded-lg object-cover shrink-0"
                                />
                              ) : (
                                <ShoppingBag className="h-5 w-5 shrink-0" />
                              )}
                              <div className="min-w-0">
                                <p className="text-xs font-semibold truncate">{m.product.title}</p>
                                <p className="text-xs font-bold">
                                  {formatUZS(m.product.discountUzs ?? m.product.priceUzs, locale)}
                                </p>
                              </div>
                            </div>
                          )}

                          {m.mediaUrl && (
                            <img
                              src={m.mediaUrl}
                              alt=""
                              className="max-h-60 rounded-xl object-contain"
                            />
                          )}

                          {m.body && (
                            <p className="whitespace-pre-line leading-relaxed break-words">
                              {m.body}
                            </p>
                          )}

                          <p className="text-[10px] opacity-70 text-right">
                            {formatDateTime(m.createdAt, locale)}
                          </p>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Pending attachments preview */}
              {(pendingMediaUrl || pendingProductId) && (
                <div className="px-4 py-2 border-t border-theme bg-theme-muted/35 flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    {pendingMediaUrl && (
                      <img src={pendingMediaUrl} alt="" className="h-10 w-10 rounded-lg object-cover" />
                    )}
                    {pendingProductId && (
                      <span className="inline-flex items-center gap-1 font-medium text-theme-primary">
                        <ShoppingBag className="h-3.5 w-3.5" />
                        {tr('Mahsulot biriktirildi', 'Товар прикреплён')}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setPendingMediaUrl(null);
                      setPendingProductId(null);
                    }}
                    className="rounded-lg p-1 text-theme-muted hover:text-theme-primary cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}

              {/* Message Composer */}
              <form
                onSubmit={handleSend}
                className="p-3.5 sm:p-4 border-t border-theme bg-theme-surface flex items-end gap-2.5"
              >
                <label
                  title={tr('Rasm yuborish', 'Отправить фото')}
                  className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-theme bg-theme-muted/50 text-theme-primary hover:bg-theme-muted cursor-pointer"
                >
                  <ImagePlus className="h-5 w-5" />
                  <input
                    type="file"
                    accept="image/*"
                    disabled={uploadingImage}
                    onChange={(e) => void handleImageUpload(e.target.files)}
                    className="visually-hidden"
                  />
                </label>

                <textarea
                  rows={mode === 'seller' ? 2 : 2}
                  value={draftBody}
                  onChange={(e) => setDraftBody(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      void handleSend();
                    }
                  }}
                  placeholder={tr('Xabar yozing...', 'Напишите сообщение...')}
                  className="flex-1 min-h-[3.5rem] max-h-36 rounded-xl border border-theme bg-theme-canvas/60 text-theme-primary placeholder:text-theme-muted px-4 py-3 text-[15px] resize-none focus:outline-none"
                />

                <Button
                  type="submit"
                  loading={sending || uploadingImage}
                  disabled={!draftBody.trim() && !pendingMediaUrl && !pendingProductId}
                  size="lg"
                  aria-label={tr('Yuborish', 'Отправить')}
                >
                  <Send className="h-4 w-4" />
                  <span className="hidden sm:inline">{tr('Yuborish', 'Отправить')}</span>
                </Button>
              </form>
            </>
          )}
        </div>
      </Card>

      {/* New Chat Store Picker Modal (Customer mode) */}
      <Modal
        open={newChatOpen}
        onClose={() => setNewChatOpen(false)}
        title={tr('Do‘kon bilan chat boshlash', 'Начать чат с магазином')}
        size="md"
      >
        <div className="space-y-4">
          <div className="relative">
            <Search
              className="h-4 w-4 text-theme-muted pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="search"
              value={storeSearch}
              onChange={(e) => setStoreSearch(e.target.value)}
              placeholder={tr('Do‘kon nomini qidiring...', 'Поиск магазина...')}
              className="w-full min-h-10 rounded-xl border border-theme bg-theme-canvas/60 text-theme-primary placeholder:text-theme-muted pl-9 pr-3 text-sm focus:outline-none"
            />
          </div>

          {storesLoading ? (
            <Spinner label={t('common.loading')} />
          ) : filteredStoreOptions.length === 0 ? (
            <p className="py-6 text-center text-sm text-theme-muted">
              {tr('Do‘kon topilmadi', 'Магазины не найдены')}
            </p>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {filteredStoreOptions.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => void handleStartChatWithStore(s.id)}
                  className="w-full flex items-center justify-between gap-3 rounded-xl border border-theme bg-theme-surface hover:bg-theme-muted p-3 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl btn-theme-primary font-bold">
                      {s.name.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-sm text-theme-primary truncate">
                          {s.name}
                        </span>
                        {s.isVerified && <VerifiedBadge />}
                      </div>
                      <p className="text-xs text-theme-muted truncate">
                        @{s.username} · {s.region}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-theme-accent shrink-0">
                    {tr('Yozish', 'Написать')} →
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
