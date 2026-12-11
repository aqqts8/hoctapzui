import { useEffect, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, BookOpenCheck, CheckCircle2 } from 'lucide-react';
import { authApi } from '../../api/authApi';
import { getApiErrorMessage } from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Button } from '../../components/common/Button';
import { ErrorBanner } from '../../components/common/ErrorBanner';
import { getHomeRouteForRole } from '../../components/layout/ProtectedRoute';

export function ResetPasswordPage() {
  const { isAuthenticated, user } = useAuth();
  const toast = useToast();
  const [searchParams] = useSearchParams();
  const urlToken = searchParams.get('token') || '';

  const [token, setToken] = useState(urlToken);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  useEffect(() => {
    if (urlToken) {
      setToken(urlToken);
    }
  }, [urlToken]);

  if (isAuthenticated && user) {
    return <Navigate to={getHomeRouteForRole(user.role)} replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const trimmedToken = token.trim();
    if (!trimmedToken) {
      setError('Vui lòng nhập mã đặt lại mật khẩu (token).');
      return;
    }
    if (!newPassword || newPassword.length < 6) {
      setError('Mật khẩu mới cần tối thiểu 6 ký tự.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Xác nhận mật khẩu mới không khớp.');
      return;
    }

    setSubmitting(true);
    try {
      const data = await authApi.resetPassword({
        token: trimmedToken,
        newPassword,
      });
      const msg = data?.message || 'Đặt lại mật khẩu thành công. Bạn có thể đăng nhập ngay.';
      setSuccessMessage(msg);
      toast.success(msg);
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setError(
        getApiErrorMessage(err, 'Mã đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.')
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F4F7FC] px-4 py-8">
      <div className="w-full max-w-md rounded-2xl border border-[#E5EAF2] bg-white p-6 shadow-[0_4px_20px_rgba(15,23,42,0.05)] sm:p-8">
        <div className="mb-6 flex items-center gap-3">
          <Link
            to="/"
            title="Về trang chủ"
            aria-label="Về trang chủ"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1E6BF1] text-white shadow-xs hover:bg-[#1557CC] transition-colors"
          >
            <BookOpenCheck className="h-5 w-5" aria-hidden="true" />
          </Link>
          <div>
            <h1 className="text-xl font-semibold text-[#0F172A]">Đặt lại mật khẩu</h1>
            <p className="text-sm text-[#475569]">
              Nhập mã xác nhận và mật khẩu mới cho tài khoản
            </p>
          </div>
        </div>

        {successMessage ? (
          <div className="space-y-4">
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-[#166534]"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#16A34A]" aria-hidden="true" />
              <span>{successMessage}</span>
            </div>
            <Link to="/login" className="block">
              <Button className="w-full" size="lg">
                Đăng nhập ngay
              </Button>
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <ErrorBanner message={error} />

            <div>
              <label
                htmlFor="reset-token"
                className="mb-1.5 block text-sm font-medium text-[#0F172A]"
              >
                Mã đặt lại mật khẩu (Token) <span className="text-[#DC2626]">*</span>
              </label>
              <input
                id="reset-token"
                type="text"
                required
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Dán mã token từ email hoặc liên kết"
                className="h-10 w-full rounded-md border border-[#E2E8F0] bg-white px-3 font-mono text-sm text-[#0F172A] placeholder:font-sans placeholder:text-[#94A3B8] focus:border-[#1E6BF1] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="reset-new-password"
                className="mb-1.5 block text-sm font-medium text-[#0F172A]"
              >
                Mật khẩu mới <span className="text-[#DC2626]">*</span>
              </label>
              <input
                id="reset-new-password"
                type="password"
                autoComplete="new-password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Tối thiểu 6 ký tự"
                className="h-10 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1E6BF1] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="reset-confirm-password"
                className="mb-1.5 block text-sm font-medium text-[#0F172A]"
              >
                Xác nhận mật khẩu mới <span className="text-[#DC2626]">*</span>
              </label>
              <input
                id="reset-confirm-password"
                type="password"
                autoComplete="new-password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Nhập lại mật khẩu mới"
                className="h-10 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1E6BF1] focus:outline-none"
              />
            </div>

            <Button type="submit" loading={submitting} className="w-full" size="lg">
              Xác nhận đặt lại mật khẩu
            </Button>
          </form>
        )}

        <div className="mt-5 flex items-center justify-between border-t border-[#E2E8F0] pt-4 text-sm">
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 font-medium text-[#475569] hover:text-[#0F172A]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Quay lại đăng nhập</span>
          </Link>
          <Link to="/forgot-password" className="font-medium text-[#1E6BF1] hover:underline">
            Gửi lại yêu cầu
          </Link>
        </div>
      </div>
    </div>
  );
}
