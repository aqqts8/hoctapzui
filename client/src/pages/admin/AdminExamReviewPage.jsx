import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ShieldCheck,
  Trash2,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { adminApi } from '../../api/adminApi';
import { getApiErrorMessage } from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import { formatDateTime, formatScore } from '../../utils/format';
import { getExamStatusMeta } from '../../utils/examStatusMeta';
import { Button } from '../../components/common/Button';
import { Card, CardBody, CardHeader } from '../../components/common/Card';
import { ErrorBanner } from '../../components/common/ErrorBanner';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { MathText } from '../../components/common/MathText';
import { Modal } from '../../components/common/Modal';
import { PageHeader } from '../../components/common/PageHeader';
import { QuestionMediaBox } from '../../components/common/QuestionMediaBox';
import { DuplicateReportPanel } from '../../components/teacher/DuplicateReportPanel';

const REJECT_SUGGESTIONS = [
  'Sai kiến thức hoặc không đúng chuẩn chương trình THPT',
  'Trùng lặp quá nhiều câu hỏi với đề đã có trên Ngân hàng đề',
  'Thiếu đáp án đúng rõ ràng hoặc cần bổ sung lời giải chi tiết',
  'Lỗi định dạng công thức Toán - Lý - Hóa chưa hiển thị đúng',
];

const QUESTION_TYPE_LABELS = {
  mcq: 'Trắc nghiệm 4 chọn',
  true_false: 'Đúng/Sai 4 ý (THPT 2025)',
  short_answer: 'Trả lời ngắn',
  essay: 'Tự luận',
};

export function AdminExamReviewPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();

  const [exam, setExam] = useState(null);
  const [liveReport, setLiveReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [approving, setApproving] = useState(false);
  const [reasonModalMode, setReasonModalMode] = useState(''); // '' | 'reject' | 'remove'
  const [reasonText, setReasonText] = useState('');
  const [submittingReason, setSubmittingReason] = useState(false);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await adminApi.getExamDetail(id);
      setExam(data?.exam || null);
      setLiveReport(data?.liveDuplicateReport || data?.exam?.duplicateReport || null);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Không thể tải thông tin chi tiết đề cần thẩm định.'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const dupMatchMap = useMemo(() => {
    const map = new Map();
    for (const m of liveReport?.matches || []) {
      map.set(m.questionIndex, m);
    }
    return map;
  }, [liveReport]);

  const handleApprove = async () => {
    if (!exam) return;
    setApproving(true);
    try {
      const res = await adminApi.approveExam(exam._id);
      toast.success(res?.message || 'Đã phê duyệt đề lên Ngân hàng đề.');
      navigate('/admin/pending');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể phê duyệt đề này.'));
    } finally {
      setApproving(false);
    }
  };

  const handleSubmitReasonAction = async (e) => {
    e.preventDefault();
    const cleanReason = reasonText.trim();
    if (cleanReason.length < 3) {
      toast.error('Vui lòng nhập rõ lý do (tối thiểu 3 ký tự).');
      return;
    }

    setSubmittingReason(true);
    try {
      if (reasonModalMode === 'reject') {
        const res = await adminApi.rejectExam(exam._id, cleanReason);
        toast.success(res?.message || 'Đã từ chối duyệt đề.');
        setReasonModalMode('');
        navigate('/admin/pending');
      } else {
        const res = await adminApi.removeFromBank(exam._id, cleanReason);
        toast.success(res?.message || 'Đã gỡ đề khỏi Ngân hàng đề.');
        setReasonModalMode('');
        navigate('/admin/bank');
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể hoàn tất thao tác xử lý đề.'));
    } finally {
      setSubmittingReason(false);
    }
  };

  if (loading) return <LoadingSkeleton rows={5} />;

  if (error || !exam) {
    return <ErrorBanner message={error || 'Không tìm thấy đề.'} onRetry={loadDetail} />;
  }

  const statusMeta = getExamStatusMeta(exam.status);

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumb={
          <span>
            <Link
              to={exam.status === 'approved' ? '/admin/bank' : '/admin/pending'}
              className="text-[#1E6BF1] hover:underline"
            >
              {exam.status === 'approved' ? 'Quản lý Ngân hàng đề' : 'Đề chờ duyệt'}
            </Link>{' '}
            / Thẩm định chi tiết
          </span>
        }
        title={exam.title}
        subtitle={[exam.grade, exam.subject, `${exam.questions?.length || 0} câu hỏi`]
          .filter(Boolean)
          .join(' • ')}
        actions={
          <>
            <span
              className={`inline-flex items-center rounded border px-2.5 py-1 text-xs font-medium ${statusMeta.badgeClass}`}
            >
              {statusMeta.label}
            </span>
            {exam.status === 'approved' ? (
              <Button
                variant="danger-outline"
                onClick={() => {
                  setReasonText('');
                  setReasonModalMode('remove');
                }}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>Gỡ khỏi Ngân hàng đề</span>
              </Button>
            ) : (
              <>
                {exam.status === 'pending' && (
                  <Button
                    variant="danger-outline"
                    onClick={() => {
                      setReasonText('');
                      setReasonModalMode('reject');
                    }}
                    disabled={approving}
                  >
                    <XCircle className="h-4 w-4" aria-hidden="true" />
                    <span>Từ chối duyệt</span>
                  </Button>
                )}
                <Button onClick={handleApprove} loading={approving}>
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  <span>Phê duyệt lên Ngân hàng đề</span>
                </Button>
              </>
            )}
          </>
        }
      />

      {/* Metadata Card */}
      <Card>
        <CardBody className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
          <div className="flex items-start gap-2">
            <UserCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#1E6BF1]" aria-hidden="true" />
            <div>
              <p className="text-[#475569]">Giáo viên gửi đề</p>
              <p className="font-semibold text-[#0F172A]">
                {exam.author?.fullName || 'Giáo viên THPT'}
              </p>
              <p className="text-[#64748B]">
                {exam.author?.email} {exam.author?.school ? `• ${exam.author.school}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-2">
            <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#1E6BF1]" aria-hidden="true" />
            <div>
              <p className="text-[#475569]">Thông tin thời gian</p>
              <p className="font-semibold text-[#0F172A]">{exam.durationMinutes} phút làm bài</p>
              <p className="text-[#64748B]">
                Gửi lúc:{' '}
                {exam.submittedForReviewAt
                  ? formatDateTime(exam.submittedForReviewAt)
                  : formatDateTime(exam.createdAt)}
              </p>
            </div>
          </div>

          <div>
            <p className="text-[#475569]">Mô tả đề thi</p>
            <p className="mt-0.5 text-[#0F172A]">
              {exam.description || 'Không có mô tả bổ sung.'}
            </p>
          </div>
        </CardBody>
      </Card>

      {exam.status === 'rejected' && exam.rejectionReason && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-xs text-[#DC2626]">
          <strong>Lý do đã từ chối / gỡ trước đó:</strong> {exam.rejectionReason}
        </div>
      )}

      {/* Duplicate Warning Summary Banner */}
      <DuplicateReportPanel
        report={liveReport}
        canEdit={false}
        onFocusQuestion={(idx) => {
          document
            .getElementById(`admin-q-${idx}`)
            ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }}
        title="Báo cáo đối chiếu trùng lặp hệ thống"
      />

      {/* Full Questions Review List */}
      <Card>
        <CardHeader>
          <h2 className="text-base font-semibold text-[#0F172A]">
            Chi tiết {exam.questions?.length || 0} câu hỏi &amp; đáp án
          </h2>
        </CardHeader>
        <CardBody className="space-y-4">
          {(exam.questions || []).map((q, idx) => {
            const qType = q.questionType || 'mcq';
            const dupMatch = dupMatchMap.get(idx);
            const cardHighlight =
              dupMatch?.matchType === 'exact'
                ? 'border-red-300 bg-red-50/30'
                : dupMatch
                  ? 'border-amber-300 bg-amber-50/30'
                  : 'border-[#E2E8F0] bg-white';

            return (
              <div
                key={q._id || idx}
                id={`admin-q-${idx}`}
                className={`rounded-lg border p-4 space-y-3 ${cardHighlight}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[#1E6BF1]">Câu {idx + 1}</span>
                    <span className="rounded border border-[#C7DBFF] bg-[#EEF4FF] px-2 py-0.5 text-[11px] font-medium text-[#1E6BF1]">
                      {QUESTION_TYPE_LABELS[qType] || QUESTION_TYPE_LABELS.mcq}
                    </span>
                    <span className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[11px] font-medium text-[#475569] tabular-nums">
                      {formatScore(q.points ?? 1)} điểm
                    </span>
                  </div>
                  {dupMatch && (
                    <span
                      className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-xs font-medium ${
                        dupMatch.matchType === 'exact'
                          ? 'border-red-200 bg-red-100 text-[#DC2626]'
                          : 'border-amber-200 bg-amber-100 text-[#D97706]'
                      }`}
                    >
                      <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                      {dupMatch.matchType === 'exact'
                        ? 'Trùng hoàn toàn 100%'
                        : `Tương đồng ${dupMatch.similarityPercent}%`}{' '}
                      ({dupMatch.matchedExamTitle})
                    </span>
                  )}
                </div>

                {dupMatch && (
                  <div className="rounded border border-amber-200 bg-white p-2.5 text-xs">
                    <p className="font-semibold text-amber-900">
                      Câu gốc đối chiếu ({dupMatch.matchedExamTitle}):
                    </p>
                    <p className="mt-1 text-[#0F172A]">
                      <MathText text={dupMatch.matchedContent} />
                    </p>
                  </div>
                )}

                <p className="text-sm font-medium text-[#0F172A] whitespace-pre-line">
                  <MathText text={q.content} />
                </p>

                {q.media?.url && <QuestionMediaBox media={q.media} compact />}

                {qType === 'mcq' && (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {(q.options || []).map((opt) => {
                      const isCorrect = opt.key === q.correctAnswer;
                      return (
                        <div
                          key={opt.key}
                          className={`flex items-center gap-2 rounded-md border px-3 py-2 text-xs ${
                            isCorrect
                              ? 'border-[#16A34A] bg-green-50 font-medium text-[#16A34A]'
                              : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]'
                          }`}
                        >
                          {isCorrect && <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />}
                          <span>
                            <strong>{opt.key}.</strong> <MathText text={opt.text} />
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}

                {qType === 'true_false' && (
                  <div className="space-y-1.5">
                    {(q.subQuestions || []).map((sub) => (
                      <div
                        key={sub.key}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs"
                      >
                        <span className="text-[#0F172A]">
                          <strong className="mr-1.5 text-[#1E6BF1]">{sub.key})</strong>
                          <MathText text={sub.text} />
                        </span>
                        <span
                          className={`rounded border px-2 py-0.5 font-semibold ${
                            sub.isTrue
                              ? 'border-green-200 bg-green-50 text-[#16A34A]'
                              : 'border-red-200 bg-red-50 text-[#DC2626]'
                          }`}
                        >
                          {sub.isTrue ? 'Đúng' : 'Sai'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {qType === 'short_answer' && (
                  <div className="rounded-md border border-green-200 bg-green-50/70 px-3 py-2 text-xs text-[#16A34A]">
                    <p>
                      <strong>Đáp án chuẩn:</strong>{' '}
                      <span className="font-semibold">{q.correctText || '—'}</span>
                    </p>
                    {Array.isArray(q.acceptedAnswers) && q.acceptedAnswers.length > 0 && (
                      <p className="mt-1 text-[#15803D]">
                        <strong>Đáp án chấp nhận khác:</strong> {q.acceptedAnswers.join(' ; ')}
                      </p>
                    )}
                  </div>
                )}

                {qType === 'essay' && (
                  <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#475569]">
                    <p className="font-semibold text-[#0F172A]">
                      Hướng dẫn chấm / Đáp án tham khảo:
                    </p>
                    <p className="mt-1 whitespace-pre-wrap">
                      {q.sampleAnswer ? (
                        <MathText text={q.sampleAnswer} />
                      ) : (
                        <span className="italic text-[#64748B]">Chưa có gợi ý chấm tự luận.</span>
                      )}
                    </p>
                  </div>
                )}

                {q.explanation ? (
                  <p className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#475569]">
                    <strong>Lời giải chi tiết:</strong> <MathText text={q.explanation} />
                  </p>
                ) : (
                  <p className="text-xs italic text-[#64748B]">Chưa có lời giải chi tiết.</p>
                )}
              </div>
            );
          })}
        </CardBody>
      </Card>

      {/* Reject or Unpublish Reason Modal */}
      <Modal
        isOpen={Boolean(reasonModalMode)}
        onClose={() => !submittingReason && setReasonModalMode('')}
        size="md"
        title={
          reasonModalMode === 'reject'
            ? 'Từ chối phê duyệt đề lên Ngân hàng đề'
            : 'Gỡ đề khỏi Ngân hàng đề công khai'
        }
      >
        <form onSubmit={handleSubmitReasonAction} className="space-y-4">
          <p className="text-xs text-[#475569]">
            Lý do này sẽ được hiển thị trực tiếp cho giáo viên ({exam.author?.fullName}) để chỉnh
            sửa lại đề.
          </p>

          <div className="flex flex-wrap gap-1.5">
            {REJECT_SUGGESTIONS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setReasonText(s)}
                className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-left text-[11px] text-[#475569] hover:border-[#1E6BF1] hover:text-[#1E6BF1]"
              >
                + {s}
              </button>
            ))}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#0F172A]">
              Lý do chi tiết <span className="text-[#DC2626]">*</span>
            </label>
            <textarea
              rows={3}
              required
              value={reasonText}
              onChange={(e) => setReasonText(e.target.value)}
              placeholder="Nhập lý do cụ thể..."
              className="w-full rounded-md border border-[#E2E8F0] p-2.5 text-sm focus:border-[#1E6BF1] focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-[#E2E8F0] pt-3">
            <Button
              variant="secondary"
              onClick={() => setReasonModalMode('')}
              disabled={submittingReason}
            >
              Hủy
            </Button>
            <Button type="submit" variant="danger" loading={submittingReason}>
              {reasonModalMode === 'reject' ? 'Xác nhận từ chối' : 'Xác nhận gỡ đề'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
