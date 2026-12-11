import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { BookOpenCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { getApiErrorMessage, SESSION_NOTICE_KEY } from '../../api/axios';
import { Button } from '../../components/common/Button';
import { ErrorBanner } from '../../components/common/ErrorBanner';
import { GoogleSignInButton } from '../../components/auth/GoogleSignInButton';
import { resolvePostLoginRoute } from '../../components/layout/ProtectedRoute';

export function LoginPage() {
  const { isAuthenticated, user, login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const fromLocation = location.state?.from;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const notice = sessionStorage.getItem(SESSION_NOTICE_KEY);
    if (notice) {
      setError(notice);
      sessionStorage.removeItem(SESSION_NOTICE_KEY);
    }
  }, []);

  if (isAuthenticated && user) {
    return <Navigate to={resolvePostLoginRoute(user.role, fromLocation)} replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('Vui lòng nhập đầy đủ email và mật khẩu.');
      return;
    }

    setSubmitting(true);
    try {
      const loggedUser = await login({ email: email.trim(), password });
      toast.success('Đăng nhập thành công.');
      navigate(resolvePostLoginRoute(loggedUser.role, fromLocation), { replace: true });
    } catch (err) {
      setError(getApiErrorMessage(err, 'Email hoặc mật khẩu không chính xác.'));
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
            <h1 className="text-xl font-semibold text-[#0F172A]">Đăng nhập</h1>
            <p className="text-sm text-[#475569]">hoctapzui</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <ErrorBanner message={error} />

          <div>
            <label htmlFor="login-email" className="mb-1.5 block text-sm font-medium text-[#0F172A]">
              Email
            </label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="vidu@thpt.edu.vn"
              className="h-10 w-full rounded-lg border border-[#E5EAF2] bg-white px-3 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1E6BF1] focus:outline-none"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label
                htmlFor="login-password"
                className="block text-sm font-medium text-[#0F172A]"
              >
                Mật khẩu
              </label>
              <Link
                to="/forgot-password"
                className="text-xs font-medium text-[#1E6BF1] hover:underline"
              >
                Quên mật khẩu?
              </Link>
            </div>
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Nhập mật khẩu"
              className="h-10 w-full rounded-lg border border-[#E5EAF2] bg-white px-3 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1E6BF1] focus:outline-none"
            />
          </div>

          <Button type="submit" loading={submitting} className="w-full" size="lg">
            Đăng nhập
          </Button>
        </form>

        <div className="my-4 flex items-center gap-3">
          <div className="h-px flex-1 bg-[#E2E8F0]" />
          <span className="text-xs font-medium uppercase text-[#64748B]">Hoặc</span>
          <div className="h-px flex-1 bg-[#E2E8F0]" />
        </div>

        <GoogleSignInButton fromLocation={fromLocation} onError={setError} />

        <p className="mt-5 text-center text-sm text-[#475569]">
          Chưa có tài khoản?{' '}
          <Link
            to="/register"
            state={location.state}
            className="font-medium text-[#1E6BF1] hover:underline"
          >
            Đăng ký tài khoản
          </Link>
        </p>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-4 text-xs">
          <Link to="/" className="font-medium text-[#475569] hover:text-[#0F172A] hover:underline">
            ← Trang chủ
          </Link>
          <Link
            to="/public-exams"
            className="inline-flex items-center justify-center rounded-md border border-emerald-200 bg-emerald-50 px-3 py-1.5 font-medium text-emerald-700 hover:bg-emerald-100 transition-colors"
          >
            Làm bài kiểm tra công khai →
          </Link>
        </div>
      </div>
    </div>
  );
}
