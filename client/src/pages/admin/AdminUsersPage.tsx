import { useCallback, useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { ROLES, type RoleName } from '@savat/shared';
import { api, getApiErrorMessage } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../i18n/I18nContext';
import { Badge, Button, Card, ErrorBanner, Spinner } from '../../components/ui/Primitives';
import { Modal } from '../../components/ui/Modal';

interface AdminUserRow {
  id: string;
  fullName: string;
  username: string;
  phone: string;
  email: string | null;
  status: 'ACTIVE' | 'SUSPENDED' | 'BANNED';
  phoneVerified: boolean;
  twoFactorEnabled: boolean;
  roles: RoleName[];
}

export function AdminUsersPage() {
  const { user: currentAdmin } = useAuth();
  const { showToast } = useToast();
  const { t, tr } = useI18n();

  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [roleModalUser, setRoleModalUser] = useState<AdminUserRow | null>(null);
  const [selectedRoles, setSelectedRoles] = useState<RoleName[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/admin/users', {
        params: {
          ...(q ? { q } : {}),
          ...(statusFilter ? { status: statusFilter } : {}),
        },
      });
      setUsers(res.data.data.items);
    } catch (err) {
      setError(getApiErrorMessage(err, tr('Foydalanuvchilar yuklanmadi', 'Не удалось загрузить пользователей')));
    } finally {
      setLoading(false);
    }
  }, [q, statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleStatusChange = async (userId: string, status: 'ACTIVE' | 'SUSPENDED' | 'BANNED') => {
    try {
      await api.patch(`/admin/users/${userId}/status`, { status });
      showToast(`${tr('Holat yangilandi', 'Статус обновлён')}: ${status}`, 'success');
      await load();
    } catch (err) {
      showToast(getApiErrorMessage(err, tr('Holatni yangilab bo‘lmadi', 'Не удалось обновить статус')), 'error');
    }
  };

  const openRoleEditor = (u: AdminUserRow) => {
    setRoleModalUser(u);
    setSelectedRoles(u.roles);
  };

  const toggleRole = (role: RoleName) => {
    setSelectedRoles((prev) =>
      prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role],
    );
  };

  const saveRoles = async () => {
    if (!roleModalUser || selectedRoles.length === 0) return;
    try {
      await api.put(`/admin/users/${roleModalUser.id}/roles`, { roles: selectedRoles });
      showToast(tr('Rollar yangilandi', 'Роли обновлены'), 'success');
      setRoleModalUser(null);
      await load();
    } catch (err) {
      showToast(getApiErrorMessage(err, tr('Rollarni yangilab bo‘lmadi', 'Не удалось обновить роли')), 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-charcoal-950">{t('admin.nav.users')}</h1>
        <p className="text-sm text-neutral-500">
          {tr(
            'Xaridor, sotuvchi, moderator va admin akkauntlari, rollar va holatlarni boshqaring.',
            'Управление аккаунтами, ролями и статусами покупателей, продавцов и админов.',
          )}
        </p>
      </div>

      <Card className="p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search
            className="h-4 w-4 text-theme-muted pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="search"
            placeholder={tr('Ism, username, telefon yoki email qidirish...', 'Поиск по имени, username, телефону...')}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="w-full min-h-11 rounded-xl border border-theme bg-theme-canvas/55 text-theme-primary placeholder:text-theme-muted pl-10 pr-3 text-sm focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="min-h-11 rounded-xl border border-theme bg-theme-canvas/55 text-theme-primary px-3 text-sm"
        >
          <option value="">{tr('Barcha holatlar', 'Все статусы')}</option>
          <option value="ACTIVE">{tr('Faol', 'Активен')}</option>
          <option value="SUSPENDED">{tr('To‘xtatilgan', 'Приостановлен')}</option>
          <option value="BANNED">{tr('Bloklangan', 'Заблокирован')}</option>
        </select>
      </Card>

      {loading && <Spinner label={t('common.loading')} />}
      {error && <ErrorBanner message={error} onRetry={() => void load()} />}

      {!loading && !error && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-theme-muted/60 border-b border-theme text-xs uppercase text-theme-muted">
                <tr>
                  <th className="px-4 py-3">{tr('Foydalanuvchi', 'Пользователь')}</th>
                  <th className="px-4 py-3">{tr('Telefon', 'Телефон')}</th>
                  <th className="px-4 py-3">{tr('Rollar', 'Роли')}</th>
                  <th className="px-4 py-3">{tr('Holat', 'Статус')}</th>
                  <th className="px-4 py-3 text-right">{tr('Amallar', 'Действия')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200/20">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-theme-muted/35">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-charcoal-950">{u.fullName}</p>
                      <p className="text-xs text-neutral-500">@{u.username}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-charcoal-800">{u.phone}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {u.roles.map((r) => (
                          <Badge key={r} tone={r === 'ADMIN' ? 'charcoal' : r === 'SELLER' ? 'emerald' : 'neutral'}>
                            {r}
                          </Badge>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <Badge
                        tone={
                          u.status === 'ACTIVE'
                            ? 'emerald'
                            : u.status === 'SUSPENDED'
                              ? 'amber'
                              : 'red'
                        }
                      >
                        {u.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex flex-wrap justify-end gap-1.5">
                        <Button size="sm" variant="secondary" onClick={() => openRoleEditor(u)}>
                          {tr('Rollar', 'Роли')}
                        </Button>
                        {u.id !== currentAdmin?.id && (
                          <>
                            {u.status === 'ACTIVE' ? (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => void handleStatusChange(u.id, 'SUSPENDED')}
                              >
                                {tr('To‘xtatish', 'Приостановить')}
                              </Button>
                            ) : (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => void handleStatusChange(u.id, 'ACTIVE')}
                              >
                                {tr('Tiklash', 'Восстановить')}
                              </Button>
                            )}
                            {u.status !== 'BANNED' && (
                              <Button
                                size="sm"
                                variant="danger"
                                onClick={() => void handleStatusChange(u.id, 'BANNED')}
                              >
                                {tr('Bloklash', 'Бан')}
                              </Button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal
        open={Boolean(roleModalUser)}
        onClose={() => setRoleModalUser(null)}
        title={`${tr('Rollarni tahrirlash', 'Редактировать роли')}: @${roleModalUser?.username || ''}`}
      >
        <div className="space-y-4">
          <div className="space-y-2">
            {Object.values(ROLES).map((role) => (
              <label key={role} className="flex items-center gap-2.5 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={selectedRoles.includes(role)}
                  onChange={() => toggleRole(role)}
                  className="h-4 w-4 accent-charcoal-950"
                />
                <span className="font-medium">{role}</span>
              </label>
            ))}
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRoleModalUser(null)}>
              {t('common.cancel')}
            </Button>
            <Button onClick={() => void saveRoles()} disabled={selectedRoles.length === 0}>
              {t('common.save')}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
