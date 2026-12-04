import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpenCheck,
  Clock,
  FileQuestion,
  Globe,
  Play,
  Search,
  Users,
} from 'lucide-react';
import { examApi } from '../../api/examApi';
import { getApiErrorMessage } from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import { formatDateTime } from '../../utils/format';
import { Button } from '../../components/common/Button';
import { Card, CardBody, CardFooter } from '../../components/common/Card';
import { EmptyState } from '../../components/common/EmptyState';
import { ErrorBanner } from '../../components/common/ErrorBanner';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { StatusBadge } from '../../components/common/StatusBadge';
import { getHomeRouteForRole } from '../../components/layout/ProtectedRoute';

export function PublicExamsPage() {
  const { isAuthenticated, user } = useAuth();
  const [exams, setExams] = useState([]);
  const [meta, setMeta] = useState({ subjects: [], grades: [] });
  const [subject, setSubject] = useState('all');
  const [grade, setGrade] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await examApi.getPublicCatalog({
        ...(subject !== 'all' ? { subject } : {}),
        ...(grade !== 'all' ? { grade } : {}),
        ...(search.trim() ? { search: search.trim() } : {}),
      });
      setExams(res?.exams || []);
      if (res?.meta) setMeta(res.meta);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Không thể tải danh sách đề thi công khai.'));
    } finally {
      setLoading(false);
    }
  }, [subject, grade, search]);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  return (
    <div className="min-h-screen bg-[#F4F7FC] text-[#0F172A]">
      {!isAuthenticated && (
        <header className="sticky top-0 z-20 border-b border-[#E5EAF2] bg-white">
          <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4">
            <Link to="/" className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#1E6BF1] text-white">
                <BookOpenCheck className="h-4 w-4" aria-hidden="true" />
              </div>
              <span className="text-sm font-bold tracking-tight text-[#0F172A] sm:text-base">
                hoctapzui
              </span>
            </Link>
            <div className="flex items-center gap-2">
              <Link to="/" className="hidden sm:inline-block px-2.5 py-1.5 text-xs font-medium text-[#475569] hover:text-[#0F172A]">
                Trang chủ
              </Link>
              <Link to="/login">
                <Button variant="secondary" size="sm">
                  Đăng nhập
                </Button>
              </Link>
              <Link to="/register">
                <Button size="sm">Đăng ký</Button>
              </Link>
            </div>
          </div>
        </header>
      )}

      <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Kho đề luyện tập tự do</span>
            </div>
            <h1 className="mt-2 text-2xl font-bold text-[#0F172A]">
              Bài kiểm tra công khai THPT
            </h1>
            <p className="mt-1 text-sm text-[#475569]">
              {isAuthenticated
                ? 'Chọn đề kiểm tra mở công khai để ôn tập thêm và kiểm tra năng lực.'
                : 'Làm bài trực tiếp không cần đăng nhập — chỉ cần nhập Họ tên, Lớp và Trường học.'}
            </p>
          </div>
          {isAuthenticated && user && (
            <Link to={getHomeRouteForRole(user.role)}>
              <Button variant="secondary" size="sm">
                Về trang chính của tôi
              </Button>
            </Link>
          )}
        </div>

        {/* Filters */}
        <div className="grid grid-cols-1 gap-3 rounded-lg border border-[#E2E8F0] bg-white p-3.5 sm:grid-cols-4">
          <div className="relative sm:col-span-2">
            <Search
              className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#64748B]"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên bài thi, chuyên đề..."
              className="h-9 w-full rounded-md border border-[#E2E8F0] bg-white pl-9 pr-3 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
            />
          </div>
          <select
            aria-label="Lọc theo môn học"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            className="h-9 rounded-md border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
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
            className="h-9 rounded-md border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
          >
            <option value="all">Tất cả khối lớp</option>
            {(meta.grades || []).map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </div>

        <ErrorBanner message={error} onRetry={loadCatalog} />

        {loading ? (
          <LoadingSkeleton rows={4} />
        ) : exams.length === 0 ? (
          <EmptyState
            icon={Globe}
            title="Chưa có bài kiểm tra công khai nào"
            description="Hiện chưa có đề thi công khai phù hợp với bộ lọc của bạn. Hãy thử lại với từ khóa hoặc môn học khác."
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {exams.map((exam) => (
              <Card key={exam._id} className="flex flex-col justify-between">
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
                    <h2 className="text-base font-semibold text-[#0F172A] leading-snug">
                      {exam.title}
                    </h2>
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

                  {(exam.openAt || exam.closeAt) && (
                    <div className="space-y-0.5 text-[11px] text-[#475569]">
                      {exam.openAt && <p>Mở đề: {formatDateTime(exam.openAt)}</p>}
                      {exam.closeAt && <p>Đóng đề: {formatDateTime(exam.closeAt)}</p>}
                    </div>
                  )}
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
      </div>
    </div>
  );
}
