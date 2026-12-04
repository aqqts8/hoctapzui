import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  ClipboardCheck,
  Clock,
  Database,
  FileText,
  GraduationCap,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { adminApi } from '../../api/adminApi';
import { getApiErrorMessage } from '../../api/axios';
import { formatDateTime } from '../../utils/format';
import { getExamStatusMeta } from '../../utils/examStatusMeta';
import { Button } from '../../components/common/Button';
import { Card, CardBody, CardHeader } from '../../components/common/Card';
import { ErrorBanner } from '../../components/common/ErrorBanner';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { PageHeader } from '../../components/common/PageHeader';

function HorizontalBarRow({ label, count, total, barClass, badgeClass }) {
  const pct = total > 0 ? Math.round((count / total) * 100) : 0;
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          {badgeClass ? (
            <span className={`inline-flex rounded border px-2 py-0.5 font-medium ${badgeClass}`}>
              {label}
            </span>
          ) : (
            <span className="font-medium text-[#0F172A] truncate">{label}</span>
          )}
        </div>
        <span className="shrink-0 font-medium text-[#475569] tabular-nums">
          {count} ({pct}%)
        </span>
      </div>
      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
        <div
          className={`h-full rounded-full transition-all ${barClass}`}
          style={{ width: `${Math.min(100, Math.max(count > 0 ? 3 : 0, pct))}%` }}
        />
      </div>
    </div>
  );
}

export function AdminDashboardPage() {
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await adminApi.getOverview();
      setOverview(data);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Không thể tải dữ liệu tổng quan hệ thống.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const usersStats = overview?.users || {};
  const studentCount = usersStats.student ?? usersStats.students ?? 0;
  const teacherCount = usersStats.teacher ?? usersStats.teachers ?? 0;
  const adminCount = usersStats.admin ?? usersStats.admins ?? 0;
  const blockedUsersCount = usersStats.blocked ?? 0;
  const totalUsers = usersStats.total ?? studentCount + teacherCount + adminCount;

  const classesCount =
    overview?.classesCount ?? overview?.totalClasses ?? overview?.classes?.total ?? overview?.classes ?? 0;
  const materialsCount =
    overview?.materialsCount ??
    overview?.totalMaterials ??
    overview?.materials?.total ??
    overview?.materials ??
    0;
  const submissionsCount =
    overview?.submissionsCount ??
    overview?.totalSubmissions ??
    overview?.submissions?.total ??
    overview?.submissions ??
    0;

  const examStats = overview?.exams || overview?.examsByStatus || {};
  const examPending = examStats.pending ?? 0;
  const examApproved = examStats.approved ?? 0;
  const examRejected = examStats.rejected ?? 0;
  const examPrivate = examStats.private ?? 0;
  const totalExams = examStats.total ?? examPending + examApproved + examRejected + examPrivate;

  const recentPendingExams = Array.isArray(overview?.recentPendingExams)
    ? overview.recentPendingExams
    : [];
  const topSubjects = Array.isArray(overview?.topSubjects) ? overview.topSubjects : [];
  const topSubjectMax = topSubjects.reduce(
    (max, item) => Math.max(max, item.totalCount ?? item.count ?? item.total ?? 0),
    0
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tổng quan hệ thống"
        subtitle="Theo dõi số liệu người dùng, lớp học, tài liệu, ngân hàng đề và lượt làm bài"
        actions={
          <>
            <Link to="/admin/pending">
              <Button variant="primary">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                <span>Duyệt đề chờ ({examPending})</span>
              </Button>
            </Link>
            <Link to="/admin/users">
              <Button variant="secondary">
                <Users className="h-4 w-4" aria-hidden="true" />
                <span>Quản lý người dùng</span>
              </Button>
            </Link>
          </>
        }
      />

      <ErrorBanner message={error} onRetry={loadOverview} />

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : (
        <>
          {/* Summary Metric Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <Card>
              <CardBody className="space-y-2 py-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#475569]">Người dùng</span>
                  <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[#EEF4FF] text-[#1E6BF1]">
                    <Users className="h-4 w-4" aria-hidden="true" />
                  </div>
                </div>
                <p className="text-2xl font-semibold text-[#0F172A] tabular-nums">{totalUsers}</p>
                <p className="text-xs text-[#64748B] tabular-nums">
                  {studentCount} HS • {teacherCount} GV • {adminCount} QTV
                  {blockedUsersCount > 0 ? ` • ${blockedUsersCount} khóa` : ''}
                </p>
              </CardBody>
            </Card>

            <Card>
              <CardBody className="space-y-2 py-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#475569]">Lớp học</span>
                  <div className="flex h-8 w-8 items-center justify-center rounded-md bg-indigo-50 text-indigo-600">
                    <GraduationCap className="h-4 w-4" aria-hidden="true" />
                  </div>
                </div>
                <p className="text-2xl font-semibold text-[#0F172A] tabular-nums">
                  {typeof classesCount === 'number' ? classesCount : 0}
                </p>
                <p className="text-xs text-[#64748B]">Lớp đang hoạt động</p>
              </CardBody>
            </Card>

            <Card>
              <CardBody className="space-y-2 py-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#475569]">Tài liệu</span>
                  <div className="flex h-8 w-8 items-center justify-center rounded-md bg-emerald-50 text-emerald-600">
                    <BookOpen className="h-4 w-4" aria-hidden="true" />
                  </div>
                </div>
                <p className="text-2xl font-semibold text-[#0F172A] tabular-nums">
                  {typeof materialsCount === 'number' ? materialsCount : 0}
                </p>
                <p className="text-xs text-[#64748B]">Học liệu toàn hệ thống</p>
              </CardBody>
            </Card>

            <Card>
              <CardBody className="space-y-2 py-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#475569]">Đề kiểm tra</span>
                  <div className="flex h-8 w-8 items-center justify-center rounded-md bg-amber-50 text-[#D97706]">
                    <FileText className="h-4 w-4" aria-hidden="true" />
                  </div>
                </div>
                <p className="text-2xl font-semibold text-[#0F172A] tabular-nums">{totalExams}</p>
                <p className="text-xs text-[#64748B] tabular-nums">
                  {examPending} chờ duyệt • {examApproved} công khai
                </p>
              </CardBody>
            </Card>

            <Card>
              <CardBody className="space-y-2 py-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#475569]">Lượt làm bài</span>
                  <div className="flex h-8 w-8 items-center justify-center rounded-md bg-green-50 text-[#16A34A]">
                    <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
                  </div>
                </div>
                <p className="text-2xl font-semibold text-[#0F172A] tabular-nums">
                  {typeof submissionsCount === 'number' ? submissionsCount : 0}
                </p>
                <p className="text-xs text-[#64748B]">Bài nộp đã ghi nhận</p>
              </CardBody>
            </Card>
          </div>

          {/* Breakdowns */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-[#0F172A]">
                  Phân bổ đề kiểm tra theo trạng thái
                </h2>
                <span className="text-xs font-medium text-[#64748B] tabular-nums">
                  Tổng: {totalExams} đề
                </span>
              </CardHeader>
              <CardBody className="space-y-4">
                <HorizontalBarRow
                  label="Đang chờ duyệt"
                  count={examPending}
                  total={totalExams}
                  barClass="bg-[#D97706]"
                  badgeClass="border-amber-200 bg-amber-50 text-[#D97706]"
                />
                <HorizontalBarRow
                  label="Đã lên Ngân hàng đề"
                  count={examApproved}
                  total={totalExams}
                  barClass="bg-[#16A34A]"
                  badgeClass="border-green-200 bg-green-50 text-[#16A34A]"
                />
                <HorizontalBarRow
                  label="Bị từ chối / Đã gỡ"
                  count={examRejected}
                  total={totalExams}
                  barClass="bg-[#DC2626]"
                  badgeClass="border-red-200 bg-red-50 text-[#DC2626]"
                />
                <HorizontalBarRow
                  label="Riêng tư (giáo viên)"
                  count={examPrivate}
                  total={totalExams}
                  barClass="bg-slate-400"
                  badgeClass="border-slate-200 bg-slate-100 text-[#475569]"
                />
              </CardBody>
            </Card>

            <Card>
              <CardHeader className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-[#0F172A]">
                  Cơ cấu tài khoản &amp; Môn học nổi bật
                </h2>
                <span className="text-xs font-medium text-[#64748B] tabular-nums">
                  {totalUsers} tài khoản
                </span>
              </CardHeader>
              <CardBody className="space-y-4">
                <HorizontalBarRow
                  label="Học sinh"
                  count={studentCount}
                  total={totalUsers}
                  barClass="bg-[#16A34A]"
                />
                <HorizontalBarRow
                  label="Giáo viên"
                  count={teacherCount}
                  total={totalUsers}
                  barClass="bg-[#1E6BF1]"
                />
                <HorizontalBarRow
                  label="Quản trị viên"
                  count={adminCount}
                  total={totalUsers}
                  barClass="bg-[#D97706]"
                />

                {topSubjects.length > 0 && (
                  <div className="border-t border-[#E2E8F0] pt-4 space-y-2.5">
                    <p className="text-xs font-semibold uppercase tracking-wide text-[#475569]">
                      Môn học có nhiều học liệu &amp; đề thi nhất
                    </p>
                    {topSubjects.slice(0, 5).map((item) => {
                      const subjName = item.subject || item._id || 'Khác';
                      const subjTotal = item.totalCount ?? item.count ?? item.total ?? 0;
                      const subjExams = item.examsCount ?? item.count ?? 0;
                      const subjMaterials = item.materialsCount ?? 0;
                      const widthPct =
                        topSubjectMax > 0 ? Math.round((subjTotal / topSubjectMax) * 100) : 0;
                      return (
                        <div key={subjName} className="flex items-center gap-3 text-xs">
                          <span className="w-28 truncate font-medium text-[#0F172A]">
                            {subjName}
                          </span>
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-[#1E6BF1]"
                              style={{ width: `${Math.max(subjTotal > 0 ? 6 : 0, widthPct)}%` }}
                            />
                          </div>
                          <span className="w-24 text-right font-medium text-[#475569] tabular-nums">
                            {subjExams} đề • {subjMaterials} TL
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardBody>
            </Card>
          </div>

          {/* Recent Pending Exams & Quick Links */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2 overflow-hidden">
              <CardHeader className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-[#D97706]" aria-hidden="true" />
                  <h2 className="text-base font-semibold text-[#0F172A]">
                    Đề thi mới gửi chờ duyệt
                  </h2>
                </div>
                <Link
                  to="/admin/pending"
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#1E6BF1] hover:underline"
                >
                  <span>Xem tất cả</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </CardHeader>

              {recentPendingExams.length === 0 ? (
                <CardBody className="py-8 text-center text-sm text-[#64748B]">
                  Hiện chưa có đề thi nào đang chờ duyệt.
                </CardBody>
              ) : (
                <div className="divide-y divide-[#E2E8F0]">
                  {recentPendingExams.map((exam) => {
                    const statusMeta = getExamStatusMeta(exam.status || 'pending');
                    return (
                      <div
                        key={exam._id}
                        className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 hover:bg-slate-50/70"
                      >
                        <div className="min-w-0 flex-1">
                          <Link
                            to={`/admin/exams/${exam._id}`}
                            className="block truncate text-sm font-medium text-[#0F172A] hover:text-[#1E6BF1]"
                          >
                            {exam.title}
                          </Link>
                          <p className="mt-0.5 text-xs text-[#475569]">
                            {[
                              exam.subject,
                              exam.grade,
                              typeof exam.questionsCount === 'number'
                                ? `${exam.questionsCount} câu`
                                : null,
                              exam.author?.fullName || exam.teacherId?.fullName,
                              formatDateTime(exam.submittedForReviewAt || exam.createdAt),
                            ]
                              .filter(Boolean)
                              .join(' • ')}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`inline-flex rounded border px-2 py-0.5 text-xs font-medium ${statusMeta.badgeClass}`}
                          >
                            {statusMeta.label}
                          </span>
                          <Link to={`/admin/exams/${exam._id}`}>
                            <Button size="sm" variant="secondary">
                              Xem &amp; Duyệt
                            </Button>
                          </Link>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>

            <Card>
              <CardHeader>
                <h2 className="text-base font-semibold text-[#0F172A]">Điều hướng nhanh</h2>
              </CardHeader>
              <CardBody className="space-y-2.5">
                <Link
                  to="/admin/pending"
                  className="flex items-center justify-between rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm font-medium text-[#0F172A] hover:border-[#1E6BF1] hover:bg-[#EEF4FF]/40"
                >
                  <span className="flex items-center gap-2.5">
                    <ShieldCheck className="h-4 w-4 text-[#D97706]" aria-hidden="true" />
                    <span>Hàng đợi duyệt đề</span>
                  </span>
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-[#D97706] tabular-nums">
                    {examPending}
                  </span>
                </Link>

                <Link
                  to="/admin/bank"
                  className="flex items-center justify-between rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm font-medium text-[#0F172A] hover:border-[#1E6BF1] hover:bg-[#EEF4FF]/40"
                >
                  <span className="flex items-center gap-2.5">
                    <Database className="h-4 w-4 text-[#16A34A]" aria-hidden="true" />
                    <span>Ngân hàng đề công khai</span>
                  </span>
                  <span className="text-xs font-semibold text-[#475569] tabular-nums">
                    {examApproved} đề
                  </span>
                </Link>

                <Link
                  to="/admin/users"
                  className="flex items-center justify-between rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm font-medium text-[#0F172A] hover:border-[#1E6BF1] hover:bg-[#EEF4FF]/40"
                >
                  <span className="flex items-center gap-2.5">
                    <Users className="h-4 w-4 text-[#1E6BF1]" aria-hidden="true" />
                    <span>Quản lý người dùng</span>
                  </span>
                  <span className="text-xs font-semibold text-[#475569] tabular-nums">
                    {totalUsers}
                  </span>
                </Link>

                <Link
                  to="/admin/classes"
                  className="flex items-center justify-between rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm font-medium text-[#0F172A] hover:border-[#1E6BF1] hover:bg-[#EEF4FF]/40"
                >
                  <span className="flex items-center gap-2.5">
                    <GraduationCap className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                    <span>Quản lý lớp học</span>
                  </span>
                  <span className="text-xs font-semibold text-[#475569] tabular-nums">
                    {typeof classesCount === 'number' ? classesCount : 0}
                  </span>
                </Link>
              </CardBody>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
