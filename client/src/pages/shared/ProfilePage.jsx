import { useState } from 'react';
import { authApi } from '../../api/authApi';
import { getApiErrorMessage } from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Button } from '../../components/common/Button';
import { Card, CardBody, CardHeader } from '../../components/common/Card';
import { ErrorBanner } from '../../components/common/ErrorBanner';
import { PageHeader } from '../../components/common/PageHeader';

export function ProfilePage() {
  const { user, updateUser } = useAuth();
  const toast = useToast();

  const hasExistingPassword =
    user?.hasPassword !== false &&
    !(user?.authProvider === 'google' && user?.hasPassword === false);

  const [profileForm, setProfileForm] = useState({
    fullName: user?.fullName || '',
    phone: user?.phone || '',
    className: user?.className || '',
    school: user?.school || '',
  });
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState('');

  const [pwdForm, setPwdForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [pwdSaving, setPwdSaving] = useState(false);
  const [pwdError, setPwdError] = useState('');

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setProfileError('');
    if (!profileForm.fullName.trim()) {
      setProfileError('Họ và tên không được để trống.');
      return;
    }

    setProfileSaving(true);
    try {
      const data = await authApi.updateProfile({
        fullName: profileForm.fullName.trim(),
        phone: profileForm.phone.trim(),
        className: profileForm.className.trim(),
        school: profileForm.school.trim(),
      });
      if (data?.user) {
        updateUser(data.user);
      }
      toast.success(data?.message || 'Cập nhật thông tin cá nhân thành công.');
    } catch (err) {
      setProfileError(getApiErrorMessage(err, 'Không thể cập nhật thông tin cá nhân.'));
    } finally {
      setProfileSaving(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPwdError('');

    if ((hasExistingPassword && !pwdForm.currentPassword) || !pwdForm.newPassword) {
      setPwdError(
        hasExistingPassword
          ? 'Vui lòng nhập mật khẩu hiện tại và mật khẩu mới.'
          : 'Vui lòng nhập mật khẩu mới.'
      );
      return;
    }
    if (pwdForm.newPassword.length < 6) {
      setPwdError('Mật khẩu mới cần tối thiểu 6 ký tự.');
      return;
    }
    if (pwdForm.newPassword !== pwdForm.confirmPassword) {
      setPwdError('Xác nhận mật khẩu mới không khớp.');
      return;
    }

    setPwdSaving(true);
    try {
      const data = await authApi.changePassword({
        ...(hasExistingPassword ? { currentPassword: pwdForm.currentPassword } : {}),
        newPassword: pwdForm.newPassword,
      });
      setPwdForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      if (user && data?.hasPassword) {
        updateUser({ ...user, hasPassword: true });
      }
      toast.success(data?.message || 'Đổi mật khẩu thành công.');
    } catch (err) {
      setPwdError(getApiErrorMessage(err, 'Không thể đổi mật khẩu.'));
    } finally {
      setPwdSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Hồ sơ cá nhân"
        subtitle="Quản lý thông tin tài khoản và bảo mật mật khẩu"
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <h2 className="text-base font-semibold text-[#0F172A]">Thông tin cá nhân</h2>
          </CardHeader>
          <CardBody>
            <form onSubmit={handleSaveProfile} className="space-y-4">
              <ErrorBanner message={profileError} />

              <div>
                <label className="mb-1.5 block text-sm font-medium text-[#0F172A]">Email</label>
                <input
                  type="email"
                  value={user?.email || ''}
                  disabled
                  className="h-10 w-full rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-sm text-[#475569]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-[#0F172A]">Vai trò</label>
                <input
                  type="text"
                  value={
                    user?.role === 'admin'
                      ? 'Quản trị viên'
                      : user?.role === 'teacher'
                        ? 'Giáo viên'
                        : 'Học sinh'
                  }
                  disabled
                  className="h-10 w-full rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-sm text-[#475569]"
                />
              </div>

              <div>
                <label
                  htmlFor="profile-fullname"
                  className="mb-1.5 block text-sm font-medium text-[#0F172A]"
                >
                  Họ và tên <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  id="profile-fullname"
                  type="text"
                  required
                  value={profileForm.fullName}
                  onChange={(e) =>
                    setProfileForm((prev) => ({ ...prev, fullName: e.target.value }))
                  }
                  className="h-10 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="profile-phone"
                  className="mb-1.5 block text-sm font-medium text-[#0F172A]"
                >
                  Số điện thoại
                </label>
                <input
                  id="profile-phone"
                  type="tel"
                  value={profileForm.phone}
                  onChange={(e) => setProfileForm((prev) => ({ ...prev, phone: e.target.value }))}
                  className="h-10 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="profile-className"
                  className="mb-1.5 block text-sm font-medium text-[#0F172A]"
                >
                  Lớp
                </label>
                <input
                  id="profile-className"
                  type="text"
                  value={profileForm.className}
                  onChange={(e) =>
                    setProfileForm((prev) => ({ ...prev, className: e.target.value }))
                  }
                  placeholder="VD: 12A1"
                  className="h-10 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="profile-school"
                  className="mb-1.5 block text-sm font-medium text-[#0F172A]"
                >
                  Trường học
                </label>
                <input
                  id="profile-school"
                  type="text"
                  value={profileForm.school}
                  onChange={(e) => setProfileForm((prev) => ({ ...prev, school: e.target.value }))}
                  className="h-10 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
                />
              </div>

              <Button type="submit" loading={profileSaving}>
                Lưu thông tin
              </Button>
            </form>
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <h2 className="text-base font-semibold text-[#0F172A]">
              {hasExistingPassword ? 'Đổi mật khẩu' : 'Thiết lập mật khẩu'}
            </h2>
          </CardHeader>
          <CardBody>
            <form onSubmit={handleChangePassword} className="space-y-4">
              <ErrorBanner message={pwdError} />

              {!hasExistingPassword && (
                <p className="text-xs text-[#475569]">
                  Tài khoản này đang đăng nhập bằng Google. Bạn có thể đặt thêm mật khẩu để đăng
                  nhập bằng email bất cứ lúc nào.
                </p>
              )}

              {hasExistingPassword && (
                <div>
                  <label
                    htmlFor="pwd-current"
                    className="mb-1.5 block text-sm font-medium text-[#0F172A]"
                  >
                    Mật khẩu hiện tại
                  </label>
                  <input
                    id="pwd-current"
                    type="password"
                    value={pwdForm.currentPassword}
                    onChange={(e) =>
                      setPwdForm((prev) => ({ ...prev, currentPassword: e.target.value }))
                    }
                    className="h-10 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label htmlFor="pwd-new" className="mb-1.5 block text-sm font-medium text-[#0F172A]">
                  Mật khẩu mới
                </label>
                <input
                  id="pwd-new"
                  type="password"
                  value={pwdForm.newPassword}
                  onChange={(e) =>
                    setPwdForm((prev) => ({ ...prev, newPassword: e.target.value }))
                  }
                  placeholder="Tối thiểu 6 ký tự"
                  className="h-10 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="pwd-confirm"
                  className="mb-1.5 block text-sm font-medium text-[#0F172A]"
                >
                  Xác nhận mật khẩu mới
                </label>
                <input
                  id="pwd-confirm"
                  type="password"
                  value={pwdForm.confirmPassword}
                  onChange={(e) =>
                    setPwdForm((prev) => ({ ...prev, confirmPassword: e.target.value }))
                  }
                  className="h-10 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
                />
              </div>

              <Button type="submit" variant="secondary" loading={pwdSaving}>
                Cập nhật mật khẩu
              </Button>
            </form>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
