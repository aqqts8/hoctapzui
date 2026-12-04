import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eye,
  Search,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { adminApi } from '../../api/adminApi';
import { getApiErrorMessage } from '../../api/axios';
import { formatDateTime } from '../../utils/format';
import { DEFAULT_SUBJECTS, THPT_GRADES } from '../../utils/questionBankMeta';
import { getExamStatusMeta } from '../../utils/examStatusMeta';
import { Button } from '../../components/common/Button';
import { Card, CardBody } from '../../components/common/Card';
import { EmptyState } from '../../components/common/EmptyState';
import { ErrorBanner } from '../../components/common/ErrorBanner';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { PageHeader } from '../../components/common/PageHeader';

const ADMIN_STATUS_TABS = [
  { id: 'pending', label: 'Chờ duyệt' },
  { id: 'rejected', label: 'Đã từ chối / Gỡ' },
  { id: 'all', label: 'Tất cả đã gửi' },
];

export function AdminPendingExamsPage() {
  const [status, setStatus] = useState('pending');
  const [subject, setSubject] = useState('all');
  const [grade, setGrade] = useState('all');
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');

  const [exams, setExams] = useState([]);
  const [counts, setCounts] = useState({ pending: 0, approved: 0, rejected: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadExams = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await adminApi.getExams({
        status,
        subject: subject === 'all' ? undefined : subject,
        grade: grade === 'all' ? undefined : grade,
        search: appliedSearch || undefined,
      });
      setExams(data?.exams || []);
      setCounts(data?.counts || { pending: 0, approved: 0, rejected: 0 });
    } catch (err) {
      setError(getApiErrorMessage(err, 'Không thể tải danh sách đề chờ duyệt.'));
    } finally {
      setLoading(false);
    }
  }, [status, subject, grade, appliedSearch]);

  useEffect(() => {
    loadExams();
  }, [loadExams]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Kiểm duyệt đề lên Ngân hàng đề"
        subtitle="Xem xét nội dung chuyên môn, đối chiếu cảnh báo trùng lặp và phê duyệt đề thi THPT từ giáo viên"
      />

      {/* Admin Queue Overview Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardBody className="flex items-center gap-3.5 py-4">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-[#D97706]">
              <Clock className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs text-[#475569]">Đang chờ duyệt</p>
              <p className="text-xl font-semibold text-[#0F172A] tabular-nums">
                {counts.pending} đề
              </p>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardBody className="flex items-center gap-3.5 py-4">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-green-50 text-[#16A34A]">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs text-[#475569]">Trên Ngân hàng đề</p>
              <p className="text-xl font-semibold text-[#0F172A] tabular-nums">
                {counts.approved} đề
              </p>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardBody className="flex items-center gap-3.5 py-4">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-red-50 text-[#DC2626]">
              <XCircle className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs text-[#475569]">Đã từ chối / Gỡ</p>
              <p className="text-xl font-semibold text-[#0F172A] tabular-nums">
                {counts.rejected} đề
              </p>
            </div>
          </CardBody>
        </Card>
      </div>

      {/* Filters & Queue Status Tabs */}
      <Card>
        <CardBody className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
            <div className="inline-flex rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-0.5">
              {ADMIN_STATUS_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatus(tab.id)}
                  className={`rounded px-3.5 py-1.5 text-xs font-medium transition-colors ${
                    status === tab.id
                      ? 'border border-[#E2E8F0] bg-white text-[#0F172A]'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  {tab.label}
                  {tab.id === 'pending' && counts.pending > 0 ? ` (${counts.pending})` : ''}
                </button>
              ))}
            </div>

            <Link to="/admin/bank">
              <Button size="sm" variant="secondary">
                Quản lý Ngân hàng đề ({counts.approved})
              </Button>
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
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
                  placeholder="Tìm kiếm tên đề chờ duyệt..."
                  className="h-9 w-full rounded-md border border-[#E2E8F0] bg-white pl-9 pr-3 text-sm focus:border-[#1E6BF1] focus:outline-none"
                />
              </div>
              <Button variant="secondary" onClick={() => setAppliedSearch(search.trim())}>
                Tìm
              </Button>
            </div>

            <div className="sm:col-span-3">
              <select
                value={grade}
                onChange={(e) => setGrade(e.target.value)}
                aria-label="Lọc theo khối lớp"
                className="h-9 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm focus:border-[#1E6BF1] focus:outline-none"
              >
                <option value="all">Tất cả khối lớp</option>
                {THPT_GRADES.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-3">
              <select
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                aria-label="Lọc theo môn học"
                className="h-9 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm focus:border-[#1E6BF1] focus:outline-none"
              >
                <option value="all">Tất cả môn học</option>
                {DEFAULT_SUBJECTS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </CardBody>
      </Card>

      <ErrorBanner message={error} onRetry={loadExams} />

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : exams.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title={
            status === 'pending'
              ? 'Hiện không có đề nào đang chờ duyệt'
              : 'Không tìm thấy đề phù hợp bộ lọc'
          }
          description="Khi giáo viên gửi đề từ mục Đề của tôi lên Ngân hàng đề, đề sẽ hiển thị tại đây để bạn thẩm định."
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="w-full overflow-x-auto">
            <table className="w-full min-w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569] whitespace-nowrap">
                  <th className="px-4 py-3">Đề thi &amp; Phân loại</th>
                  <th className="px-4 py-3">Giáo viên gửi</th>
                  <th className="px-4 py-3">Thời gian gửi</th>
                  <th className="px-4 py-3">Cảnh báo trùng lặp</th>
                  <th className="px-4 py-3">Trạng thái</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {exams.map((exam) => {
                  const statusMeta = getExamStatusMeta(exam.status);
                  const dupCount = exam.duplicateReport?.duplicateCount || 0;
                  const exactCount = exam.duplicateReport?.exactCount || 0;

                  return (
                    <tr key={exam._id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3.5 max-w-[280px]">
                        <Link
                          to={`/admin/exams/${exam._id}`}
                          className="font-medium text-[#0F172A] hover:text-[#1E6BF1] line-clamp-2"
                        >
                          {exam.title}
                        </Link>
                        <p className="mt-0.5 text-xs text-[#475569]">
                          {[exam.grade, exam.subject, `${exam.questionsCount} câu`]
                            .filter(Boolean)
                            .join(' • ')}
                        </p>
                      </td>

                      <td className="px-4 py-3.5 text-xs text-[#475569]">
                        <p className="font-medium text-[#0F172A]">
                          {exam.author?.fullName || 'Giáo viên'}
                        </p>
                        <p className="text-[#64748B]">{exam.author?.email}</p>
                      </td>

                      <td className="px-4 py-3.5 text-xs text-[#475569] whitespace-nowrap">
                        {exam.submittedForReviewAt
                          ? formatDateTime(exam.submittedForReviewAt)
                          : formatDateTime(exam.updatedAt)}
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        {dupCount > 0 ? (
                          <span
                            className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-xs font-medium ${
                              exactCount > 0
                                ? 'border-red-200 bg-red-50 text-[#DC2626]'
                                : 'border-amber-200 bg-amber-50 text-[#D97706]'
                            }`}
                          >
                            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              Nghi trùng {dupCount}/{exam.questionsCount} câu
                            </span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded border border-green-200 bg-green-50 px-2 py-0.5 text-xs font-medium text-[#16A34A]">
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Không phát hiện trùng</span>
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded border px-2 py-0.5 text-xs font-medium ${statusMeta.badgeClass}`}
                        >
                          {statusMeta.label}
                        </span>
                      </td>

                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <Link to={`/admin/exams/${exam._id}`}>
                          <Button size="sm" variant={exam.status === 'pending' ? 'primary' : 'secondary'}>
                            {exam.status === 'pending' ? (
                              <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : (
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            <span>{exam.status === 'pending' ? 'Thẩm định đề' : 'Xem chi tiết'}</span>
                          </Button>
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}

