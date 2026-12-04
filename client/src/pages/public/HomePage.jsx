import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpenCheck,
  ChevronRight,
  Clock,
  FileQuestion,
  Globe,
  GraduationCap,
  LogIn,
  Play,
  Search,
  UserCheck,
  Users,
} from 'lucide-react';
import { examApi } from '../../api/examApi';
import { getApiErrorMessage } from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../../components/common/Button';
import { Card, CardBody, CardFooter } from '../../components/common/Card';
import { EmptyState } from '../../components/common/EmptyState';
import { ErrorBanner } from '../../components/common/ErrorBanner';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { StatusBadge } from '../../components/common/StatusBadge';
import { getHomeRouteForRole } from '../../components/layout/ProtectedRoute';

const QUICK_ACCESS_ITEMS = [
  {
    title: 'Làm đề công khai',
    subtitle: 'Chọn đề theo môn và làm bài ngay',
    href: '#bai-kiem-tra',
    icon: Globe,
    iconBg: 'bg-emerald-50 text-emerald-600',
  },
  {
    title: 'Học sinh vào lớp',
    subtitle: 'Làm bài tập giáo viên giao & xem điểm',
    to: '/login',
    icon: GraduationCap,
    iconBg: 'bg-[#EEF4FF] text-[#1E6BF1]',
  },
  {
    title: 'Giáo viên quản lý',
    subtitle: 'Tạo đề, quản lý lớp & chấm bài',
    to: '/login',
    icon: UserCheck,
    iconBg: 'bg-amber-50 text-amber-600',
  },
];

export function HomePage() {
  const { isAuthenticated, user } = useAuth();
  const [exams, setExams] = useState([]);
  const [totalPublic, setTotalPublic] = useState(0);
  const [meta, setMeta] = useState({ subjects: [], grades: [] });
  const [subject, setSubject] = useState('all');
  const [grade, setGrade] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadPublicExams = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await examApi.getPublicCatalog({
        limit: 6,
        ...(subject !== 'all' ? { subject } : {}),
        ...(grade !== 'all' ? { grade } : {}),
        ...(search.trim() ? { search: search.trim() } : {}),
      });
      setExams(res?.exams || []);
      setTotalPublic(res?.pagination?.total ?? (res?.exams || []).length);
      if (res?.meta) setMeta(res.meta);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Không thể tải danh sách bài kiểm tra công khai.'));
    } finally {
      setLoading(false);
    }
  }, [subject, grade, search]);

  useEffect(() => {
    loadPublicExams();
  }, [loadPublicExams]);

  return (
    <div className="min-h-screen bg-[#F4F7FC] text-[#0F172A]">
      {/* Compact Azota-style Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-[#E5EAF2] bg-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-8">
            <Link to="/" className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1E6BF1] text-white shadow-xs">
                <BookOpenCheck className="h-5 w-5" aria-hidden="true" />
              </div>
              <span className="text-base font-bold tracking-tight text-[#0F172A] sm:text-lg">
                hoctapzui
              </span>
            </Link>

            <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#475569]">
              <a href="#gioi-thieu" className="hover:text-[#1E6BF1] transition-colors">
                Giới thiệu
              </a>
              <a href="#bai-kiem-tra" className="hover:text-[#1E6BF1] transition-colors">
                Bài kiểm tra
              </a>
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            {isAuthenticated && user ? (
              <>
                <span className="hidden sm:inline-block text-xs font-medium text-[#475569]">
                  Xin chào, <strong className="text-[#0F172A]">{user.fullName}</strong>
                </span>
                <Link to={getHomeRouteForRole(user.role)}>
                  <Button size="sm">
                    <GraduationCap className="h-4 w-4" aria-hidden="true" />
                    <span>Vào trang của tôi</span>
                  </Button>
                </Link>
              </>
            ) : (
              <>
                <Link
                  to="/register"
                  className="hidden sm:inline-flex h-9 items-center rounded-lg border border-[#D8E1EE] bg-white px-4 text-sm font-medium text-[#0F172A] hover:bg-[#F4F7FC] transition-colors"
                >
                  Đăng ký
                </Link>
                <Link to="/login">
                  <Button size="sm">
                    <LogIn className="h-4 w-4" aria-hidden="true" />
                    <span>Đăng nhập</span>
                  </Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Compact Hero Section */}
      <section id="gioi-thieu" className="border-b border-[#E5EAF2] bg-white py-8 sm:py-12">
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-8 px-4 sm:px-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <h1 className="text-2xl font-bold tracking-tight text-[#0F172A] sm:text-4xl lg:leading-[1.2]">
              Luyện đề thông minh,{' '}
              <span className="text-[#1E6BF1]">bứt phá điểm số mỗi ngày</span>
            </h1>

            <p className="max-w-xl text-sm text-[#475569] sm:text-base leading-relaxed">
              Nền tảng học tập và kiểm tra trực tuyến gọn nhẹ: làm bài công khai tức thì, chấm điểm
              tự động và quản lý lớp học dễ dàng.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <a href="#bai-kiem-tra">
                <Button size="lg">
                  <span>Làm bài kiểm tra ngay</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </a>
              <Link to={isAuthenticated && user ? getHomeRouteForRole(user.role) : '/login'}>
                <Button variant="secondary" size="lg">
                  {isAuthenticated && user ? 'Vào lớp học của tôi' : 'Đăng nhập lớp học'}
                </Button>
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-[#E5EAF2] bg-[#F4F7FC] p-4 sm:p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#475569]">
                  Truy cập nhanh
                </p>
                <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                  {totalPublic > 0 ? `${totalPublic} đề công khai` : 'Mở công khai'}
                </span>
              </div>

              <div className="space-y-2.5">
                {QUICK_ACCESS_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const targetUrl =
                    item.to && isAuthenticated && user ? getHomeRouteForRole(user.role) : item.to;
                  const content = (
                    <>
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${item.iconBg}`}
                        >
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#0F172A]">{item.title}</p>
                          <p className="truncate text-xs text-[#64748B]">{item.subtitle}</p>
                        </div>
                      </div>
                      <ChevronRight
                        className="h-4 w-4 shrink-0 text-[#94A3B8] group-hover:text-[#1E6BF1] transition-colors"
                        aria-hidden="true"
                      />
                    </>
                  );

                  const cardClass =
                    'group flex items-center justify-between gap-3 rounded-xl border border-[#E5EAF2] bg-white px-3.5 py-2.5 transition-all hover:border-[#1E6BF1]/40 hover:shadow-xs';

                  return item.href ? (
                    <a key={item.title} href={item.href} className={cardClass}>
                      {content}
                    </a>
                  ) : (
                    <Link key={item.title} to={targetUrl} className={cardClass}>
                      {content}
                    </Link>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Public Exams Section right on Home Page */}
      <section id="bai-kiem-tra" className="mx-auto max-w-7xl space-y-5 px-4 py-8 sm:px-6 sm:py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-[#0F172A] sm:text-2xl">
              Các bài kiểm tra công khai
            </h2>
            <p className="mt-1 text-sm text-[#475569]">
              Chọn môn học hoặc khối lớp để bắt đầu làm bài ngay.
            </p>
          </div>
          <Link
            to="/public-exams"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1E6BF1] hover:underline"
          >
            <span>Xem toàn bộ kho đề</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        {/* Search & Filter */}
        <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#E5EAF2] bg-white p-3 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:grid-cols-4">
          <div className="relative sm:col-span-2">
            <Search
              className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#64748B]"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm theo tên bài kiểm tra, chủ đề..."
              className="h-9 w-full rounded-lg border border-[#E5EAF2] bg-white pl-9 pr-3 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
            />
          </div>
          <select
            aria-label="Lọc theo môn học"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            className="h-9 rounded-lg border border-[#E5EAF2] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
          >
            <option value="all">Tất cả môn học</option>
            {(meta.subjects || []).map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <select
            aria-label="Lọc theo khối lớp"
            value={grade}
            onChange={(e) => setGrade(e.target.value)}
            className="h-9 rounded-lg border border-[#E5EAF2] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
          >
            <option value="all">Tất cả khối lớp</option>
            {(meta.grades || []).map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </div>

        <ErrorBanner message={error} onRetry={loadPublicExams} />

        {loading ? (
          <LoadingSkeleton rows={4} />
        ) : exams.length === 0 ? (
          <EmptyState
            icon={Globe}
            title="Chưa tìm thấy bài kiểm tra phù hợp"
            description="Hãy thử đổi bộ lọc môn học, khối lớp hoặc đăng nhập tài khoản lớp học để làm bài giáo viên giao."
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {exams.map((exam) => (
              <Card
                key={exam._id}
                className="flex flex-col justify-between transition-all hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md"
              >
                <CardBody className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium">
                      {exam.subject && (
                        <span className="rounded border border-[#C7DBFF] bg-[#EEF4FF] px-2 py-0.5 text-[#1E6BF1]">
                          {exam.subject}
                        </span>
                      )}
                      {exam.grade && (
                        <span className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[#475569]">
                          {exam.grade}
                        </span>
                      )}
                    </div>
                    <StatusBadge
                      status={exam.notOpenedYet ? 'Chưa mở' : exam.status || 'Sẵn sàng'}
                    />
                  </div>

                  <div>
                    <h3 className="text-base font-semibold text-[#0F172A] leading-snug">
                      {exam.title}
                    </h3>
                    {exam.teacher?.fullName && (
                      <p className="mt-0.5 text-xs text-[#475569]">
                        GV: {exam.teacher.fullName}
                        {exam.teacher.school ? ` • ${exam.teacher.school}` : ''}
                      </p>
                    )}
                  </div>

                  {exam.description && (
                    <p className="line-clamp-2 text-xs text-[#475569]">{exam.description}</p>
                  )}

                  <div className="grid grid-cols-2 gap-2 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 text-xs text-[#475569]">
                    <div className="flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        <strong className="text-[#0F172A]">{exam.durationMinutes}</strong> phút
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <FileQuestion className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        <strong className="text-[#0F172A]">{exam.totalQuestions}</strong> câu
                      </span>
                    </div>
                    <div className="col-span-2 flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        Đã có <strong className="text-[#0F172A]">{exam.submittedCount || 0}</strong> lượt nộp bài
                      </span>
                    </div>
                  </div>
                </CardBody>

                <CardFooter className="flex flex-wrap items-center justify-between gap-2">
                  {exam.inProgressAttemptId ? (
                    <Link to={`/exams/${exam._id}/take`} className="flex-1">
                      <Button className="w-full" size="sm">
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Tiếp tục làm bài</span>
                      </Button>
                    </Link>
                  ) : exam.canStart ? (
                    <Link to={`/exams/${exam._id}/take`} className="flex-1">
                      <Button className="w-full" size="sm">
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {isAuthenticated && exam.attemptsUsed > 0 ? 'Làm lại' : 'Làm bài ngay'}
                        </span>
                      </Button>
                    </Link>
                  ) : (
                    <span className="text-xs text-[#64748B]">
                      {exam.notOpenedYet
                        ? 'Chưa đến thời gian mở đề'
                        : exam.isClosed
                          ? 'Bài kiểm tra đã hết hạn'
                          : 'Đã sử dụng hết lượt làm bài'}
                    </span>
                  )}

                  {isAuthenticated && (exam.latestAttemptId || exam.bestAttemptId) && (
                    <Link
                      to={`/student/attempts/${exam.latestAttemptId || exam.bestAttemptId}/result`}
                    >
                      <Button variant="secondary" size="sm">
                        Xem kết quả
                      </Button>
                    </Link>
                  )}
                </CardFooter>
              </Card>
            ))}
          </div>
        )}
      </section>

      <footer className="border-t border-[#E5EAF2] bg-white py-5 text-xs text-[#64748B]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 sm:px-6">
          <p className="font-medium text-[#475569]">
            hoctapzui — Hệ thống học tập và kiểm tra trực tuyến
          </p>
          <div className="flex items-center gap-4">
            <Link to="/public-exams" className="hover:text-[#0F172A]">
              Kho đề công khai
            </Link>
            <Link to="/login" className="hover:text-[#0F172A]">
              Đăng nhập
            </Link>
            <Link to="/register" className="hover:text-[#0F172A]">
              Đăng ký
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

