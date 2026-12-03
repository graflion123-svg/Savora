import { Link } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../i18n/I18nContext';
import { ChatWorkspace } from '../../components/chat/ChatWorkspace';
import { Button, EmptyState } from '../../components/ui/Primitives';

export function ChatsPage() {
  const { isAuthenticated } = useAuth();
  const { t, tr } = useI18n();

  if (!isAuthenticated) {
    return (
      <div className="mx-auto max-w-lg py-10">
        <EmptyState
          icon={<Lock className="h-6 w-6" />}
          title={tr('Sotuvchilar bilan yozishish uchun kiring', 'Войдите, чтобы писать продавцам')}
          description={tr(
            'Do‘konlar bilan o‘lcham, yetkazib berish va mavjudlik bo‘yicha shaxsiy yozishma uchun tizimga kiring.',
            'Войдите в аккаунт, чтобы задать вопросы магазинам о размерах, доставке и наличии товаров.',
          )}
          action={
            <Link to="/login">
              <Button>{t('auth.signIn')}</Button>
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl">
      <ChatWorkspace mode="customer" />
    </div>
  );
}
