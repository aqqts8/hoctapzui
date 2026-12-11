import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { BookOpenCheck, MailCheck } from 'lucide-react';
import {
  clearPendingGoogleOnboarding,
  readPendingGoogleOnboarding,
  useAuth,
} from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { getApiErrorMessage } from '../../api/axios';
import { Button } from '../../components/common/Button';
import { ErrorBanner } from '../../components/common/ErrorBanner';
import { resolvePostLoginRoute } from '../../components/layout/ProtectedRoute';

export function CompleteGoogleProfilePage() {
  const { isAuthenticated, user, completeGoogleProfile } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const fromLocation = location.state?.from;

  const [pending] = useState(() => readPendingGoogleOnboarding());
  const verifiedEmail = location.state?.email || pending?.email || '';

  // Intentionally initialize fullName, className, and school empty so user enters real info
  const [form, setForm] = useState({
    role: 'student',
    fullName: '',
    className: '',
    school: '',
    phone: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!pending?.onboardingToken && !isAuthenticated) {
      navigate('/login', { replace: true });
    }
  }, [pending, isAuthenticated, navigate]);

  if (isAuthenticated && user) {
    return <Navigate to={resolvePostLoginRoute(user.role, fromLocation)} replace />;
  }

  if (!pending?.onboardingToken) {
    return null;
  }

  const updateField = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const fullName = form.fullName.trim();
    const className = form.className.trim();
    const school = form.school.trim();

    if (fullName.length < 2) {
      setError('Vui lòng nhập họ và tên thật của bạn (tối thiểu 2 ký tự).');
      return;
    }
    if (form.role === 'student' && !className) {
      setError('Vui lòng nhập tên lớp học của bạn.');
      return;
    }
    if (school.length < 2) {
      setError('Vui lòng nhập tên trường học của bạn (tối thiểu 2 ký tự).');
      return;
    }

    setSubmitting(true);
    try {
      const createdUser = await completeGoogleProfile({
        onboardingToken: pending.onboardingToken,
        role: form.role,
        fullName,
        className,
        school,
        phone: form.phone.trim(),
      });
      toast.success('Hoàn tất thông tin và đăng nhập thành công.');
      navigate(resolvePostLoginRoute(createdUser.role, fromLocation), { replace: true });
    } catch (err) {
      setError(getApiErrorMessage(err, 'Không thể hoàn tất đăng ký tài khoản Google.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F4F7FC] px-4 py-8">
      <div className="w-full max-w-lg rounded-2xl border border-[#E5EAF2] bg-white p-6 shadow-[0_4px_20px_rgba(15,23,42,0.05)] sm:p-8">
        <div className="mb-5 flex items-center gap-3">
          <Link
            to="/"
            title="Về trang chủ"
            aria-label="Về trang chủ"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1E6BF1] text-white shadow-xs hover:bg-[#1557CC] transition-colors"
          >
            <BookOpenCheck className="h-5 w-5" aria-hidden="true" />
          </Link>
          <div>
            <h1 className="text-xl font-semibold text-[#0F172A]">Hoàn tất thông tin tài khoản</h1>
            <p className="text-sm text-[#475569]">
              Nhập họ tên thật, lớp và trường học thay cho tên hiển thị Google
            </p>
          </div>
        </div>

        <div className="mb-4 flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
          <MailCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            Đã xác thực email Google: <strong>{verifiedEmail}</strong>
          </span>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <ErrorBanner message={error} />

          <fieldset>
            <legend className="mb-1.5 block text-sm font-medium text-[#0F172A]">
              Vai trò tài khoản
            </legend>
            <div className="grid grid-cols-2 gap-3">
              {[
                { value: 'student', label: 'Học sinh' },
                { value: 'teacher', label: 'Giáo viên' },
              ].map((item) => {
                const selected = form.role === item.value;
                return (
                  <label
                    key={item.value}
                    className={`flex cursor-pointer items-center gap-2.5 rounded-md border px-3.5 py-2.5 text-sm font-medium transition-colors ${
                      selected
                        ? 'border-[#1E6BF1] bg-[#EEF4FF] text-[#1E6BF1]'
                        : 'border-[#E2E8F0] bg-white text-[#475569] hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="radio"
                      name="googleRole"
                      value={item.value}
                      checked={selected}
                      onChange={() => updateField('role', item.value)}
                      className="h-4 w-4 accent-[#1E6BF1]"
                    />
                    <span>{item.label}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div>
            <label
              htmlFor="google-fullName"
              className="mb-1.5 block text-sm font-medium text-[#0F172A]"
            >
              Họ và tên <span className="text-[#DC2626]">*</span>
            </label>
            <input
              id="google-fullName"
              type="text"
              required
              value={form.fullName}
              onChange={(e) => updateField('fullName', e.target.value)}
              placeholder="VD: Nguyễn Văn An"
              className="h-10 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="google-className"
                className="mb-1.5 block text-sm font-medium text-[#0F172A]"
              >
                Lớp {form.role === 'student' && <span className="text-[#DC2626]">*</span>}
              </label>
              <input
                id="google-className"
                type="text"
                required={form.role === 'student'}
                value={form.className}
                onChange={(e) => updateField('className', e.target.value)}
                placeholder={form.role === 'student' ? 'VD: 12A1' : 'VD: Tổ Toán'}
                className="h-10 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="google-school"
                className="mb-1.5 block text-sm font-medium text-[#0F172A]"
              >
                Trường học <span className="text-[#DC2626]">*</span>
              </label>
              <input
                id="google-school"
                type="text"
                required
                value={form.school}
                onChange={(e) => updateField('school', e.target.value)}
                placeholder="VD: THPT Chu Văn An"
                className="h-10 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="google-phone"
              className="mb-1.5 block text-sm font-medium text-[#0F172A]"
            >
              Số điện thoại
            </label>
            <input
              id="google-phone"
              type="tel"
              value={form.phone}
              onChange={(e) => updateField('phone', e.target.value)}
              placeholder="09xxxxxxxx"
              className="h-10 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
            />
          </div>

          <Button type="submit" loading={submitting} className="w-full" size="lg">
            Hoàn tất &amp; Vào hệ thống
          </Button>
        </form>

        <div className="mt-4 text-center">
          <Link
            to="/login"
            onClick={() => clearPendingGoogleOnboarding()}
            className="text-xs font-medium text-[#475569] hover:text-[#0F172A] hover:underline"
          >
            ← Quay lại màn hình đăng nhập
          </Link>
        </div>
      </div>
    </div>
  );
}

