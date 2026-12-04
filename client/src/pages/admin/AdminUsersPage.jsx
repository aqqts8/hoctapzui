import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  KeyRound,
  Lock,
  Search,
  Unlock,
  Users,
} from 'lucide-react';
import { adminApi } from '../../api/adminApi';
import { getApiErrorMessage } from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { formatDateTime } from '../../utils/format';
import { Button } from '../../components/common/Button';
import { Card, CardBody } from '../../components/common/Card';
import { EmptyState } from '../../components/common/EmptyState';
import { ErrorBanner } from '../../components/common/ErrorBanner';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { Modal } from '../../components/common/Modal';
import { PageHeader } from '../../components/common/PageHeader';

const ROLE_META = {
  student: {
    label: 'Học sinh',
    badgeClass: 'border-green-200 bg-green-50 text-[#16A34A]',
  },
  teacher: {
    label: 'Giáo viên',
    badgeClass: 'border-[#C7DBFF] bg-[#EEF4FF] text-[#1E6BF1]',
  },
  admin: {
    label: 'Quản trị viên',
    badgeClass: 'border-amber-200 bg-amber-50 text-[#D97706]',
  },
};

export function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const toast = useToast();

  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const [users, setUsers] = useState([]);
  const [counts, setCounts] = useState({ total: 0, active: 0, blocked: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyUserId, setBusyUserId] = useState('');

  const [resetTarget, setResetTarget] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resetError, setResetError] = useState('');
  const [resetting, setResetting] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await adminApi.getUsers({
        role: roleFilter === 'all' ? undefined : roleFilter,
        status: statusFilter === 'all' ? undefined : statusFilter,
        search: appliedSearch || undefined,
      });
      setUsers(Array.isArray(data?.users) ? data.users : []);
      if (data?.counts) {
        setCounts(data.counts);
      }
    } catch (err) {
      setError(getApiErrorMessage(err, 'Không thể tải danh sách người dùng.'));
    } finally {
      setLoading(false);
    }
  }, [roleFilter, statusFilter, appliedSearch]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleToggleBlock = async (targetUser) => {
    const nextBlocked = !targetUser.isBlocked;
    setBusyUserId(targetUser._id);
    try {
      const res = await adminApi.updateUser(targetUser._id, { isBlocked: nextBlocked });
      toast.success(
        res?.message ||
          (nextBlocked
            ? `Đã khóa tài khoản "${targetUser.fullName}".`
            : `Đã mở khóa tài khoản "${targetUser.fullName}".`)
      );
      await loadUsers();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể cập nhật trạng thái tài khoản.'));
    } finally {
      setBusyUserId('');
    }
  };

  const handleSwitchRole = async (targetUser) => {
    const nextRole = targetUser.role === 'teacher' ? 'student' : 'teacher';
    setBusyUserId(targetUser._id);
    try {
      const res = await adminApi.updateUser(targetUser._id, { role: nextRole });
      toast.success(
        res?.message ||
          `Đã chuyển vai trò "${targetUser.fullName}" sang ${ROLE_META[nextRole]?.label}.`
      );
      await loadUsers();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể thay đổi vai trò tài khoản.'));
    } finally {
      setBusyUserId('');
    }
  };

  const openResetModal = (targetUser) => {
    setResetTarget(targetUser);
    setNewPassword('');
    setConfirmPassword('');
    setResetError('');
  };

  const handleSubmitResetPassword = async (e) => {
    e.preventDefault();
    if (!resetTarget) return;
    setResetError('');

    if (!newPassword || newPassword.length < 6) {
      setResetError('Mật khẩu mới cần tối thiểu 6 ký tự.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setResetError('Xác nhận mật khẩu mới không khớp.');
      return;
    }

    setResetting(true);
    try {
      const res = await adminApi.updateUser(resetTarget._id, { newPassword });
      toast.success(
        res?.message || `Đã đặt lại mật khẩu cho "${resetTarget.fullName}".`
      );
      setResetTarget(null);
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setResetError(getApiErrorMessage(err, 'Không thể đặt lại mật khẩu.'));
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Quản lý người dùng"
        subtitle="Tìm kiếm, phân quyền giáo viên / học sinh, khóa tài khoản vi phạm hoặc đặt lại mật khẩu"
        actions={
          !loading && (
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
              <span className="rounded border border-[#E2E8F0] bg-white px-2.5 py-1 text-[#0F172A] tabular-nums">
                Tổng: {counts.total}
              </span>
              <span className="rounded border border-green-200 bg-green-50 px-2.5 py-1 text-[#16A34A] tabular-nums">
                Hoạt động: {counts.active}
              </span>
              <span className="rounded border border-red-200 bg-red-50 px-2.5 py-1 text-[#DC2626] tabular-nums">
                Đã khóa: {counts.blocked}
              </span>
            </div>
          )
        }
      />

      <Card>
        <CardBody className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
          <div className="sm:col-span-6 flex gap-2">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#64748B]"
                aria-hidden="true"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') setAppliedSearch(search.trim());
                }}
                placeholder="Tìm theo họ tên, email, trường..."
                className="h-9 w-full rounded-md border border-[#E2E8F0] bg-white pl-9 pr-3 text-sm focus:border-[#1E6BF1] focus:outline-none"
              />
            </div>
            <Button variant="secondary" onClick={() => setAppliedSearch(search.trim())}>
              Tìm
            </Button>
          </div>

          <div className="sm:col-span-3">
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              aria-label="Lọc theo vai trò"
              className="h-9 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm focus:border-[#1E6BF1] focus:outline-none"
            >
              <option value="all">Tất cả vai trò</option>
              <option value="student">Học sinh</option>
              <option value="teacher">Giáo viên</option>
              <option value="admin">Quản trị viên</option>
            </select>
          </div>

          <div className="sm:col-span-3">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Lọc theo trạng thái"
              className="h-9 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm focus:border-[#1E6BF1] focus:outline-none"
            >
              <option value="all">Tất cả trạng thái</option>
              <option value="active">Hoạt động</option>
              <option value="blocked">Đã khóa</option>
            </select>
          </div>
        </CardBody>
      </Card>

      <ErrorBanner message={error} onRetry={loadUsers} />

      {loading ? (
        <LoadingSkeleton rows={5} />
      ) : users.length === 0 ? (
        <EmptyState
          icon={Users}
          title="Không tìm thấy người dùng phù hợp"
          description="Thử thay đổi từ khóa tìm kiếm hoặc bộ lọc vai trò / trạng thái."
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="w-full overflow-x-auto">
            <table className="w-full min-w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569] whitespace-nowrap">
                  <th className="px-4 py-3">Người dùng</th>
                  <th className="px-4 py-3">Vai trò</th>
                  <th className="px-4 py-3">Trạng thái</th>
                  <th className="px-4 py-3">Ngày tạo</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {users.map((u) => {
                  const roleMeta = ROLE_META[u.role] || ROLE_META.student;
                  const isSelf = currentUser?._id && String(u._id) === String(currentUser._id);
                  const isAdminAccount = u.role === 'admin';
                  const isBusy = busyUserId === u._id;

                  return (
                    <tr key={u._id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3.5 max-w-[260px]">
                        <p className="font-medium text-[#0F172A] truncate">
                          {u.fullName}
                          {isSelf && (
                            <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-normal text-[#475569]">
                              Bạn
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-[#64748B] truncate">{u.email}</p>
                        {u.school && (
                          <p className="mt-0.5 text-xs text-[#475569] truncate">{u.school}</p>
                        )}
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded border px-2 py-0.5 text-xs font-medium ${roleMeta.badgeClass}`}
                        >
                          {roleMeta.label}
                        </span>
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        {u.isBlocked ? (
                          <span className="inline-flex items-center rounded border border-red-200 bg-red-50 px-2 py-0.5 text-xs font-medium text-[#DC2626]">
                            Đã khóa
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded border border-green-200 bg-green-50 px-2 py-0.5 text-xs font-medium text-[#16A34A]">
                            Hoạt động
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-xs text-[#475569] whitespace-nowrap">
                        {formatDateTime(u.createdAt)}
                      </td>

                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          {!isSelf && !isAdminAccount && (
                            <>
                              <Button
                                size="sm"
                                variant={u.isBlocked ? 'secondary' : 'danger-outline'}
                                disabled={isBusy}
                                onClick={() => handleToggleBlock(u)}
                              >
                                {u.isBlocked ? (
                                  <>
                                    <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>Mở khóa</span>
                                  </>
                                ) : (
                                  <>
                                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>Khóa</span>
                                  </>
                                )}
                              </Button>

                              <Button
                                size="sm"
                                variant="secondary"
                                disabled={isBusy}
                                onClick={() => handleSwitchRole(u)}
                              >
                                <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Đổi vai trò</span>
                              </Button>
                            </>
                          )}

                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={isBusy}
                            onClick={() => openResetModal(u)}
                          >
                            <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Đặt lại mật khẩu</span>
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal
        isOpen={Boolean(resetTarget)}
        onClose={() => !resetting && setResetTarget(null)}
        size="sm"
        title={`Đặt lại mật khẩu`}
      >
        <form onSubmit={handleSubmitResetPassword} className="space-y-4">
          <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#475569]">
            Tài khoản:{' '}
            <strong className="font-semibold text-[#0F172A]">{resetTarget?.fullName}</strong> (
            {resetTarget?.email})
          </div>

          <ErrorBanner message={resetError} />

          <div>
            <label
              htmlFor="admin-reset-new-password"
              className="mb-1.5 block text-xs font-medium text-[#0F172A]"
            >
              Mật khẩu mới <span className="text-[#DC2626]">*</span>
            </label>
            <input
              id="admin-reset-new-password"
              type="password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Tối thiểu 6 ký tự"
              className="h-9 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm focus:border-[#1E6BF1] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="admin-reset-confirm-password"
              className="mb-1.5 block text-xs font-medium text-[#0F172A]"
            >
              Xác nhận mật khẩu mới <span className="text-[#DC2626]">*</span>
            </label>
            <input
              id="admin-reset-confirm-password"
              type="password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Nhập lại mật khẩu mới"
              className="h-9 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm focus:border-[#1E6BF1] focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-[#E2E8F0] pt-3">
            <Button
              variant="secondary"
              onClick={() => setResetTarget(null)}
              disabled={resetting}
            >
              Hủy
            </Button>
            <Button type="submit" loading={resetting}>
              Lưu mật khẩu mới
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
