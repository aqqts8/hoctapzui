import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { ArrowLeft, BookOpenCheck, CheckCircle2, KeyRound } from 'lucide-react';
import { authApi } from '../../api/authApi';
import { getApiErrorMessage } from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../../components/common/Button';
import { ErrorBanner } from '../../components/common/ErrorBanner';
import { getHomeRouteForRole } from '../../components/layout/ProtectedRoute';

export function ForgotPasswordPage() {
  const { isAuthenticated, user } = useAuth();

  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  if (isAuthenticated && user) {
    return <Navigate to={getHomeRouteForRole(user.role)} replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const trimmedEmail = email.trim();

    if (!trimmedEmail) {
      setError('Vui lòng nhập địa chỉ email tài khoản.');
      return;
    }
    if (!/^\S+@\S+\.\S+$/.test(trimmedEmail)) {
      setError('Email không đúng định dạng.');
      return;
    }

    setSubmitting(true);
    try {
      const data = await authApi.forgotPassword({ email: trimmedEmail });
      setResult(data || { message: 'Yêu cầu đặt lại mật khẩu đã được ghi nhận.' });
    } catch (err) {
      setError(getApiErrorMessage(err, 'Không thể gửi yêu cầu đặt lại mật khẩu.'));
    } finally {
      setSubmitting(false);
    }
  };

  const devToken =
    result?.devResetToken ||
    (() => {
      if (!result?.devResetUrl) return '';
      try {
        return new URL(result.devResetUrl, window.location.origin).searchParams.get('token') || '';
      } catch {
        return '';
      }
    })();

  const devResetPath = devToken
    ? `/reset-password?token=${encodeURIComponent(devToken)}`
    : result?.devResetUrl || '';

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
            <h1 className="text-xl font-semibold text-[#0F172A]">Quên mật khẩu</h1>
            <p className="text-sm text-[#475569]">
              Nhập email để nhận liên kết đặt lại mật khẩu
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <ErrorBanner message={error} />

          {result && (
            <div
              role="status"
              className="space-y-3 rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-[#166534]"
            >
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#16A34A]" aria-hidden="true" />
                <div className="space-y-1">
                  <p className="font-medium">
                    {result.message ||
                      'Nếu email tồn tại trong hệ thống, liên kết đặt lại mật khẩu đã được gửi.'}
                  </p>
                  <p className="text-xs text-[#15803D]">
                    Vui lòng kiểm tra hộp thư đến hoặc mục Spam. Liên kết có hiệu lực trong 15 phút.
                  </p>
                </div>
              </div>

              {(devResetPath || devToken) && (
                <div className="rounded-md border border-[#C7DBFF] bg-white p-3 text-xs text-[#0F172A]">
                  <p className="font-semibold text-[#1E6BF1] flex items-center gap-1.5">
                    <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Chế độ phát triển</span>
                  </p>
                  {devToken && (
                    <p className="mt-1.5 text-[#475569]">
                      Mã đặt lại:{' '}
                      <code className="rounded bg-[#F8FAFC] px-1.5 py-0.5 font-mono font-semibold text-[#0F172A] border border-[#E2E8F0]">
                        {devToken}
                      </code>
                    </p>
                  )}
                  {devResetPath && (
                    <div className="mt-2">
                      {devResetPath.startsWith('/') ? (
                        <Link
                          to={devResetPath}
                          className="inline-flex items-center gap-1.5 rounded-md bg-[#1E6BF1] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1557CC]"
                        >
                          Mở trang đặt lại mật khẩu
                        </Link>
                      ) : (
                        <a
                          href={devResetPath}
                          className="inline-flex items-center gap-1.5 rounded-md bg-[#1E6BF1] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1557CC]"
                        >
                          Mở trang đặt lại mật khẩu
                        </a>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          <div>
            <label htmlFor="forgot-email" className="mb-1.5 block text-sm font-medium text-[#0F172A]">
              Email tài khoản
            </label>
            <input
              id="forgot-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="vidu@thpt.edu.vn"
              className="h-10 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1E6BF1] focus:outline-none"
            />
          </div>

          <Button type="submit" loading={submitting} className="w-full" size="lg">
            Gửi liên kết đặt lại mật khẩu
          </Button>
        </form>

        <div className="mt-5 flex items-center justify-between border-t border-[#E2E8F0] pt-4 text-sm">
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 font-medium text-[#475569] hover:text-[#0F172A]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Quay lại đăng nhập</span>
          </Link>
          <Link to="/reset-password" className="font-medium text-[#1E6BF1] hover:underline">
            Đã có mã đặt lại?
          </Link>
        </div>
      </div>
    </div>
  );
}
