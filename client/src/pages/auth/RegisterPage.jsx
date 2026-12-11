import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { BookOpenCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { getApiErrorMessage } from '../../api/axios';
import { Button } from '../../components/common/Button';
import { ErrorBanner } from '../../components/common/ErrorBanner';
import { GoogleSignInButton } from '../../components/auth/GoogleSignInButton';
import { resolvePostLoginRoute } from '../../components/layout/ProtectedRoute';

export function RegisterPage() {
  const { isAuthenticated, user, register } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const fromLocation = location.state?.from;

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    password: '',
    confirmPassword: '',
    role: 'student',
    phone: '',
    className: '',
    school: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (isAuthenticated && user) {
    return <Navigate to={resolvePostLoginRoute(user.role, fromLocation)} replace />;
  }

  const updateField = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!form.fullName.trim() || !form.email.trim() || !form.password) {
      setError('Vui lòng điền họ tên, email và mật khẩu.');
      return;
    }
    if (form.password.length < 6) {
      setError('Mật khẩu cần tối thiểu 6 ký tự.');
      return;
    }
    if (form.password !== form.confirmPassword) {
      setError('Mật khẩu xác nhận không khớp.');
      return;
    }

    setSubmitting(true);
    try {
      const createdUser = await register({
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        password: form.password,
        role: form.role,
        phone: form.phone.trim(),
        className: form.className.trim(),
        school: form.school.trim(),
      });
      toast.success('Đăng ký tài khoản thành công.');
      navigate(resolvePostLoginRoute(createdUser.role, fromLocation), { replace: true });
    } catch (err) {
      setError(getApiErrorMessage(err, 'Không thể đăng ký tài khoản.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F4F7FC] px-4 py-8">
      <div className="w-full max-w-lg rounded-2xl border border-[#E5EAF2] bg-white p-6 shadow-[0_4px_20px_rgba(15,23,42,0.05)] sm:p-8">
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
            <h1 className="text-xl font-semibold text-[#0F172A]">Đăng ký tài khoản</h1>
            <p className="text-sm text-[#475569]">Chọn vai trò và điền thông tin cá nhân</p>
          </div>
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
                      name="role"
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
            <label htmlFor="reg-name" className="mb-1.5 block text-sm font-medium text-[#0F172A]">
              Họ và tên <span className="text-[#DC2626]">*</span>
            </label>
            <input
              id="reg-name"
              type="text"
              required
              value={form.fullName}
              onChange={(e) => updateField('fullName', e.target.value)}
              placeholder="Nguyễn Văn A"
              className="h-10 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="reg-email" className="mb-1.5 block text-sm font-medium text-[#0F172A]">
              Email <span className="text-[#DC2626]">*</span>
            </label>
            <input
              id="reg-email"
              type="email"
              required
              value={form.email}
              onChange={(e) => updateField('email', e.target.value)}
              placeholder="name@school.edu.vn"
              className="h-10 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="reg-password"
                className="mb-1.5 block text-sm font-medium text-[#0F172A]"
              >
                Mật khẩu <span className="text-[#DC2626]">*</span>
              </label>
              <input
                id="reg-password"
                type="password"
                required
                value={form.password}
                onChange={(e) => updateField('password', e.target.value)}
                placeholder="Tối thiểu 6 ký tự"
                className="h-10 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="reg-confirm"
                className="mb-1.5 block text-sm font-medium text-[#0F172A]"
              >
                Xác nhận mật khẩu <span className="text-[#DC2626]">*</span>
              </label>
              <input
                id="reg-confirm"
                type="password"
                required
                value={form.confirmPassword}
                onChange={(e) => updateField('confirmPassword', e.target.value)}
                placeholder="Nhập lại mật khẩu"
                className="h-10 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="reg-className"
                className="mb-1.5 block text-sm font-medium text-[#0F172A]"
              >
                Lớp
              </label>
              <input
                id="reg-className"
                type="text"
                value={form.className}
                onChange={(e) => updateField('className', e.target.value)}
                placeholder="VD: 12A1"
                className="h-10 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="reg-school" className="mb-1.5 block text-sm font-medium text-[#0F172A]">
                Trường học
              </label>
              <input
                id="reg-school"
                type="text"
                value={form.school}
                onChange={(e) => updateField('school', e.target.value)}
                placeholder="THPT..."
                className="h-10 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="reg-phone" className="mb-1.5 block text-sm font-medium text-[#0F172A]">
              Số điện thoại
            </label>
            <input
              id="reg-phone"
              type="tel"
              value={form.phone}
              onChange={(e) => updateField('phone', e.target.value)}
              placeholder="09xxxxxxxx"
              className="h-10 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
            />
          </div>

          <Button type="submit" loading={submitting} className="w-full" size="lg">
            Tạo tài khoản
          </Button>
        </form>

        <div className="my-4 flex items-center gap-3">
          <div className="h-px flex-1 bg-[#E2E8F0]" />
          <span className="text-xs font-medium uppercase text-[#64748B]">Hoặc</span>
          <div className="h-px flex-1 bg-[#E2E8F0]" />
        </div>

        <GoogleSignInButton fromLocation={fromLocation} onError={setError} />

        <p className="mt-5 text-center text-sm text-[#475569]">
          Đã có tài khoản?{' '}
          <Link
            to="/login"
            state={location.state}
            className="font-medium text-[#1E6BF1] hover:underline"
          >
            Đăng nhập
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
