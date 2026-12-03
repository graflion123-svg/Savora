import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageCircle, Send, Smile, X } from 'lucide-react';
import { api, getApiErrorMessage } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useI18n } from '../../i18n/I18nContext';
import { Modal } from '../ui/Modal';
import { Button, Spinner } from '../ui/Primitives';

interface CommentDTO {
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

const QUICK_EMOJIS = [
  '😊', '❤️', '🔥', '👏', '😍', '👍',
  '😂', '🤩', '🙌', '💯', '🥰', '✨',
  '👌', '🎉', '🛍️', '💎', '🤍', '🤝',
];

export function CommentsPanel({
  postId,
  active,
  onCommentAdded,
  onCountLoaded,
  onClose,
  variant = 'modal',
}: {
  postId: string | null;
  active: boolean;
  onCommentAdded: (postId: string) => void;
  onCountLoaded?: (count: number) => void;
  onClose?: () => void;
  variant?: 'modal' | 'sidebar';
}) {
  const { isAuthenticated, user } = useAuth();
  const { showToast } = useToast();
  const { locale, t, tr } = useI18n();

  const [comments, setComments] = useState<CommentDTO[]>([]);
  const [loading, setLoading] = useState(false);
  const [body, setBody] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showEmojiBar, setShowEmojiBar] = useState(variant === 'sidebar');
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const onCountLoadedRef = useRef(onCountLoaded);

  useEffect(() => {
    onCountLoadedRef.current = onCountLoaded;
  }, [onCountLoaded]);

  useEffect(() => {
    if (!active || !postId) return;
    let cancelled = false;
    setLoading(true);
    api
      .get(`/social/posts/${postId}/comments`)
      .then((res) => {
        if (cancelled) return;
        const list = res.data.data as CommentDTO[];
        setComments(list);
        onCountLoadedRef.current?.(list.length);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [active, postId]);

  const insertEmoji = (emoji: string) => {
    const el = textareaRef.current;
    if (!el) {
      setBody((prev) => `${prev}${emoji}`.slice(0, 600));
      return;
    }
    const start = el.selectionStart ?? body.length;
    const end = el.selectionEnd ?? body.length;
    const next = (body.slice(0, start) + emoji + body.slice(end)).slice(0, 600);
    setBody(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = Math.min(start + emoji.length, next.length);
      el.setSelectionRange(pos, pos);
    });
  };

  const submitComment = async () => {
    if (!postId || !body.trim() || submitting) return;
    setSubmitting(true);
    try {
      const res = await api.post(`/social/posts/${postId}/comments`, { body: body.trim() });
      const created = res.data.data as CommentDTO;
      setComments((prev) => {
        const next = [created, ...prev];
        onCountLoaded?.(next.length);
        return next;
      });
      setBody('');
      onCommentAdded(postId);
    } catch (err) {
      showToast(getApiErrorMessage(err, tr('Izoh yuborilmadi', 'Не удалось отправить комментарий')), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitComment();
  };

  const sendLabel = tr('Yuborish', 'Отправить');
  const emptyLabel = tr(
    'Hali izohlar yo‘q. Birinchi bo‘lib fikr bildiring!',
    'Комментариев пока нет. Будьте первым!',
  );

  const composerBlock = isAuthenticated && user ? (
    <form
      onSubmit={handleSubmit}
      className={`rounded-2xl border border-theme bg-theme-muted/35 space-y-2.5 ${
        variant === 'sidebar' ? 'p-3.5' : 'p-4 space-y-3'
      }`}
    >
      {/* Show only the user's display name above the comment box (never role badges) */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full btn-theme-primary text-xs font-bold">
            {user.fullName.trim().charAt(0).toUpperCase() || '?'}
          </div>
          <span className="text-sm font-semibold text-theme-primary truncate">
            {user.fullName}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setShowEmojiBar((v) => !v)}
          aria-pressed={showEmojiBar}
          aria-label={tr('Smiliklar', 'Смайлы')}
          title={tr('Smilik qo‘shish', 'Добавить смайл')}
          className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
            showEmojiBar
              ? 'border-transparent btn-theme-primary'
              : 'border-theme bg-theme-surface text-theme-muted hover:text-theme-primary'
          }`}
        >
          <Smile className="h-3.5 w-3.5" />
          <span>{tr('Smilik', 'Смайлы')}</span>
        </button>
      </div>

      {showEmojiBar && (
        <div
          className="flex flex-wrap gap-1 rounded-xl border border-theme bg-theme-surface p-2"
          role="group"
          aria-label={tr('Tezkor smiliklar', 'Быстрые смайлы')}
        >
          {QUICK_EMOJIS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => insertEmoji(emoji)}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-base hover:bg-theme-muted transition-transform hover:scale-110 cursor-pointer"
            >
              {emoji}
            </button>
          ))}
        </div>
      )}

      <div>
        <label htmlFor={`comment-input-${variant}`} className="visually-hidden">
          {t('feed.writeComment')}
        </label>
        <textarea
          ref={textareaRef}
          id={`comment-input-${variant}`}
          rows={variant === 'sidebar' ? 3 : 3}
          required
          maxLength={600}
          placeholder={t('feed.writeComment')}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void submitComment();
            }
          }}
          className="w-full min-h-[5.25rem] rounded-xl border border-theme bg-theme-surface p-3 text-base sm:text-sm text-theme-primary placeholder:text-theme-muted focus:outline-none focus:ring-2 focus:ring-black/15 resize-y"
        />
      </div>

      <div className="flex items-center justify-between gap-3">
        <span className="text-xs text-theme-muted">{body.length}/600</span>
        <Button
          type="submit"
          loading={submitting}
          disabled={!body.trim()}
          size="md"
          aria-label={sendLabel}
        >
          <Send className="h-4 w-4" />
          <span>{sendLabel}</span>
        </Button>
      </div>
    </form>
  ) : (
    <div className="rounded-2xl border border-theme bg-theme-muted/50 p-4 text-sm text-theme-primary flex items-center justify-between gap-3">
      <span>{tr('Izoh qoldirish uchun tizimga kiring', 'Войдите, чтобы оставить комментарий')}</span>
      <Link to="/login" onClick={onClose} className="font-semibold text-theme-accent underline shrink-0">
        {t('auth.signIn')}
      </Link>
    </div>
  );

  const listBlock = loading ? (
    <div className="flex-1 py-10 flex items-center justify-center">
      <Spinner label={t('common.loading')} />
    </div>
  ) : comments.length === 0 ? (
    <div className="flex-1 py-10 flex flex-col items-center justify-center text-center space-y-2 text-theme-muted">
      <MessageCircle className="h-8 w-8 opacity-50" />
      <p className="text-sm">{emptyLabel}</p>
    </div>
  ) : (
    <div
      className={`space-y-3 overflow-y-auto overscroll-contain pr-1 flex-1 min-h-0 ${
        variant === 'modal' ? 'md:max-h-[46dvh]' : ''
      }`}
    >
      {comments.map((c) => {
        const displayName = c.user.fullName || c.user.username;
        return (
          <div
            key={c.id}
            className="rounded-2xl border border-theme bg-theme-surface p-3.5 space-y-2"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-theme-muted text-xs font-bold text-theme-primary">
                  {displayName.trim().charAt(0).toUpperCase() || '?'}
                </div>
                <span className="text-sm font-semibold text-theme-primary truncate">
                  {displayName}
                </span>
              </div>
              <span className="text-xs text-theme-muted shrink-0">
                {formatDateTime(c.createdAt, locale)}
              </span>
            </div>
            <p className="text-sm sm:text-[15px] leading-relaxed text-theme-primary whitespace-pre-line pl-10.5">
              {c.body}
            </p>
          </div>
        );
      })}
    </div>
  );

  if (variant === 'sidebar') {
    return (
      <div className="flex flex-col h-full min-h-0">
        <div className="flex items-center justify-between gap-3 border-b border-theme px-4 py-3.5 shrink-0">
          <div className="flex items-center gap-2">
            <MessageCircle className="h-4 w-4 text-theme-accent" />
            <h2 className="text-base font-semibold text-theme-primary">
              {t('feed.comments')} ({comments.length})
            </h2>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label={tr('Yopish', 'Закрыть')}
              className="rounded-lg p-1.5 text-theme-muted hover:bg-theme-muted hover:text-theme-primary cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="flex-1 min-h-0 flex flex-col gap-3 p-4 overflow-hidden">
          {listBlock}
          <div className="shrink-0 pt-1">{composerBlock}</div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3.5 overflow-hidden">
      {listBlock}
      <div className="shrink-0 pt-1">{composerBlock}</div>
    </div>
  );
}

export function CommentsModal({
  postId,
  open,
  onClose,
  onCommentAdded,
}: {
  postId: string | null;
  open: boolean;
  onClose: () => void;
  onCommentAdded: (postId: string) => void;
}) {
  const { t } = useI18n();
  const [count, setCount] = useState(0);

  const modalTitle = count > 0 ? `${t('feed.comments')} (${count})` : t('feed.comments');

  return (
    <Modal open={open} onClose={onClose} title={modalTitle} size="lg" bottomSheetOnMobile>
      <CommentsPanel
        postId={postId}
        active={open}
        onCommentAdded={onCommentAdded}
        onCountLoaded={setCount}
        onClose={onClose}
        variant="modal"
      />
    </Modal>
  );
}
