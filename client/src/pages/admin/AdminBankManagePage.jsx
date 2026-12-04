import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Database, Eye, Search, Trash2 } from 'lucide-react';
import { adminApi } from '../../api/adminApi';
import { getApiErrorMessage } from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import { formatDateTime } from '../../utils/format';
import { DEFAULT_SUBJECTS, THPT_GRADES } from '../../utils/questionBankMeta';
import { Button } from '../../components/common/Button';
import { Card, CardBody } from '../../components/common/Card';
import { EmptyState } from '../../components/common/EmptyState';
import { ErrorBanner } from '../../components/common/ErrorBanner';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { Modal } from '../../components/common/Modal';
import { PageHeader } from '../../components/common/PageHeader';

export function AdminBankManagePage() {
  const toast = useToast();

  const [subject, setSubject] = useState('all');
  const [grade, setGrade] = useState('all');
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');

  const [exams, setExams] = useState([]);
  const [counts, setCounts] = useState({ pending: 0, approved: 0, rejected: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [removingExam, setRemovingExam] = useState(null);
  const [removeReason, setRemoveReason] = useState('');
  const [removing, setRemoving] = useState(false);

  const loadApprovedExams = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await adminApi.getExams({
        status: 'approved',
        subject: subject === 'all' ? undefined : subject,
        grade: grade === 'all' ? undefined : grade,
        search: appliedSearch || undefined,
      });
      setExams(data?.exams || []);
      setCounts(data?.counts || { pending: 0, approved: 0, rejected: 0 });
    } catch (err) {
      setError(getApiErrorMessage(err, 'Không thể tải danh sách Ngân hàng đề.'));
    } finally {
      setLoading(false);
    }
  }, [subject, grade, appliedSearch]);

  useEffect(() => {
    loadApprovedExams();
  }, [loadApprovedExams]);

  const handleConfirmRemove = async (e) => {
    e.preventDefault();
    if (!removingExam) return;
    if (removeReason.trim().length < 3) {
      toast.error('Vui lòng nhập lý do gỡ đề khỏi Ngân hàng đề.');
      return;
    }

    setRemoving(true);
    try {
      const res = await adminApi.removeFromBank(removingExam._id, removeReason.trim());
      toast.success(res?.message || 'Đã gỡ đề khỏi Ngân hàng đề.');
      setRemovingExam(null);
      setRemoveReason('');
      await loadApprovedExams();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể gỡ đề khỏi Ngân hàng đề.'));
    } finally {
      setRemoving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Quản lý Ngân hàng đề"
        subtitle="Theo dõi các bộ đề THPT đang công khai trên Ngân hàng đề và gỡ bỏ đề vi phạm nếu phát hiện sai sót"
        actions={
          <Link to="/admin/pending">
            <Button variant="secondary">
              Đề chờ duyệt {counts.pending > 0 ? `(${counts.pending})` : ''}
            </Button>
          </Link>
        }
      />

      <Card>
        <CardBody className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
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
                placeholder="Tìm kiếm bộ đề công khai..."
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
        </CardBody>
      </Card>

      <ErrorBanner message={error} onRetry={loadApprovedExams} />

      {loading ? (
        <LoadingSkeleton rows={5} />
      ) : exams.length === 0 ? (
        <EmptyState
          icon={Database}
          title="Chưa có bộ đề công khai phù hợp"
          description="Phê duyệt các đề chờ duyệt từ giáo viên để xuất bản lên Ngân hàng đề."
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="w-full overflow-x-auto">
            <table className="w-full min-w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569] whitespace-nowrap">
                  <th className="px-4 py-3">Bộ đề THPT</th>
                  <th className="px-4 py-3">Tác giả</th>
                  <th className="px-4 py-3">Số câu &amp; Thời lượng</th>
                  <th className="px-4 py-3">Ngày phê duyệt</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {exams.map((exam) => (
                  <tr key={exam._id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3.5 max-w-[300px]">
                      <Link
                        to={`/admin/exams/${exam._id}`}
                        className="font-medium text-[#0F172A] hover:text-[#1E6BF1] line-clamp-2"
                      >
                        {exam.title}
                      </Link>
                      <p className="mt-0.5 text-xs text-[#475569]">
                        {[exam.grade, exam.subject].filter(Boolean).join(' • ')}
                      </p>
                    </td>

                    <td className="px-4 py-3.5 text-xs text-[#475569]">
                      <p className="font-medium text-[#0F172A]">
                        {exam.author?.fullName || 'Giáo viên THPT'}
                      </p>
                      <p className="text-[#64748B]">{exam.author?.email}</p>
                    </td>

                    <td className="px-4 py-3.5 text-xs text-[#475569] tabular-nums whitespace-nowrap">
                      <p className="font-medium text-[#0F172A]">{exam.questionsCount} câu</p>
                      <p>{exam.durationMinutes} phút</p>
                    </td>

                    <td className="px-4 py-3.5 text-xs text-[#475569] whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 text-[#16A34A] font-medium">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        {exam.reviewedAt ? formatDateTime(exam.reviewedAt) : formatDateTime(exam.updatedAt)}
                      </span>
                    </td>

                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        <Link to={`/admin/exams/${exam._id}`}>
                          <Button size="sm" variant="secondary">
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Xem chi tiết</span>
                          </Button>
                        </Link>
                        <Button
                          size="sm"
                          variant="danger-outline"
                          onClick={() => {
                            setRemovingExam(exam);
                            setRemoveReason('');
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Gỡ bỏ</span>
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal
        isOpen={Boolean(removingExam)}
        onClose={() => !removing && setRemovingExam(null)}
        size="md"
        title={`Gỡ "${removingExam?.title || ''}" khỏi Ngân hàng đề`}
      >
        <form onSubmit={handleConfirmRemove} className="space-y-4">
          <p className="text-xs text-[#475569]">
            Đề này sẽ bị ẩn khỏi Ngân hàng đề công khai và chuyển về trạng thái bị từ chối với ghi
            chú gửi về tác giả ({removingExam?.author?.fullName || 'giáo viên'}).
          </p>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#0F172A]">
              Lý do gỡ đề khỏi Ngân hàng đề <span className="text-[#DC2626]">*</span>
            </label>
            <textarea
              rows={3}
              required
              value={removeReason}
              onChange={(e) => setRemoveReason(e.target.value)}
              placeholder="VD: Phát hiện sai sót kiến thức hoặc đáp án cần chỉnh sửa..."
              className="w-full rounded-md border border-[#E2E8F0] p-2.5 text-sm focus:border-[#1E6BF1] focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-[#E2E8F0] pt-3">
            <Button
              variant="secondary"
              onClick={() => setRemovingExam(null)}
              disabled={removing}
            >
              Hủy
            </Button>
            <Button type="submit" variant="danger" loading={removing}>
              Xác nhận gỡ khỏi Ngân hàng đề
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

