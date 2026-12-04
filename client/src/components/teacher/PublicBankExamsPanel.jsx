import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  ClipboardPlus,
  Clock,
  Copy,
  Database,
  Eye,
  Search,
  UserCheck,
} from 'lucide-react';
import { classApi } from '../../api/classApi';
import { examApi } from '../../api/examApi';
import { getApiErrorMessage } from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import { formatDateTime, formatScore } from '../../utils/format';
import { DEFAULT_SUBJECTS, THPT_GRADES } from '../../utils/questionBankMeta';
import { Button } from '../common/Button';
import { Card, CardBody } from '../common/Card';
import { EmptyState } from '../common/EmptyState';
import { ErrorBanner } from '../common/ErrorBanner';
import { LoadingSkeleton } from '../common/LoadingSkeleton';
import { MathText } from '../common/MathText';
import { Modal } from '../common/Modal';
import { QuestionMediaBox } from '../common/QuestionMediaBox';

const QUESTION_TYPE_LABELS = {
  mcq: 'Trắc nghiệm 4 chọn',
  true_false: 'Đúng/Sai 4 ý',
  short_answer: 'Trả lời ngắn',
  essay: 'Tự luận',
};

export function PublicBankExamsPanel({ onSummaryUpdate }) {
  const toast = useToast();
  const navigate = useNavigate();

  const [grade, setGrade] = useState('all');
  const [subject, setSubject] = useState('all');
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [page, setPage] = useState(1);

  const [exams, setExams] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 1 });
  const [meta, setMeta] = useState({
    totalApproved: 0,
    bySubject: {},
    subjects: DEFAULT_SUBJECTS,
    grades: THPT_GRADES,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Preview exam modal
  const [previewExam, setPreviewExam] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  // Clone or assign directly to class modal
  const [assignModalExam, setAssignModalExam] = useState(null);
  const [classes, setClasses] = useState([]);
  const [assignTitle, setAssignTitle] = useState('');
  const [assignDuration, setAssignDuration] = useState(45);
  const [selectedClassIds, setSelectedClassIds] = useState([]);
  const [cloningId, setCloningId] = useState('');
  const [assigning, setAssigning] = useState(false);

  const loadBankExams = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await examApi.getPublicBank({
        grade: grade === 'all' ? undefined : grade,
        subject: subject === 'all' ? undefined : subject,
        search: appliedSearch || undefined,
        page,
        limit: 12,
      });
      setExams(data?.exams || []);
      setPagination(data?.pagination || { page: 1, total: 0, totalPages: 1 });
      if (data?.meta) {
        setMeta(data.meta);
        if (onSummaryUpdate) onSummaryUpdate(data.meta.totalApproved || 0);
      }
    } catch (err) {
      setError(getApiErrorMessage(err, 'Không thể tải danh sách Ngân hàng đề.'));
    } finally {
      setLoading(false);
    }
  }, [grade, subject, appliedSearch, page, onSummaryUpdate]);

  useEffect(() => {
    loadBankExams();
  }, [loadBankExams]);

  const handlePreviewExam = async (exam) => {
    setPreviewExam({ ...exam, questions: [] });
    setPreviewLoading(true);
    try {
      const data = await examApi.getPublicBankExam(exam._id);
      setPreviewExam(data?.exam || exam);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể tải nội dung đề trong Ngân hàng đề.'));
      setPreviewExam(null);
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleCloneToMine = async (exam) => {
    setCloningId(exam._id);
    try {
      const res = await examApi.clone(exam._id, {
        title: `${exam.title} (Từ Ngân hàng đề)`,
      });
      toast.success('Đã lấy đề về Đề của tôi để bạn tùy chỉnh.');
      if (res?.exam?._id) {
        navigate(`/teacher/exams/${res.exam._id}/edit`);
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể tải đề về Đề của tôi.'));
    } finally {
      setCloningId('');
    }
  };

  const openAssignModal = async (exam) => {
    setAssignModalExam(exam);
    setAssignTitle(exam.title);
    setAssignDuration(exam.durationMinutes || 45);
    setSelectedClassIds([]);
    try {
      const clsRes = await classApi.getAll();
      setClasses(clsRes?.classes || []);
    } catch {
      setClasses([]);
    }
  };

  const handleAssignToClasses = async (e) => {
    e.preventDefault();
    if (!assignModalExam) return;
    if (selectedClassIds.length === 0) {
      toast.error('Vui lòng chọn ít nhất 1 lớp học để giao đề.');
      return;
    }

    setAssigning(true);
    try {
      await examApi.clone(assignModalExam._id, {
        title: assignTitle.trim() || assignModalExam.title,
        durationMinutes: Number(assignDuration) || assignModalExam.durationMinutes || 45,
        classIds: selectedClassIds,
      });
      toast.success(
        `Đã giao đề "${assignTitle.trim() || assignModalExam.title}" cho ${selectedClassIds.length} lớp học.`
      );
      setAssignModalExam(null);
      navigate('/teacher/exams');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể giao đề từ Ngân hàng đề.'));
    } finally {
      setAssigning(false);
    }
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardBody className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => {
                setSubject('all');
                setPage(1);
              }}
              className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                subject === 'all'
                  ? 'border-[#1E6BF1] bg-[#EEF4FF] text-[#1E6BF1]'
                  : 'border-[#E2E8F0] bg-white text-[#475569] hover:bg-slate-50'
              }`}
            >
              Tất cả môn ({meta.totalApproved})
            </button>
            {(meta.subjects || DEFAULT_SUBJECTS).map((subj) => {
              const cnt = meta.bySubject?.[subj] || 0;
              return (
                <button
                  key={subj}
                  type="button"
                  onClick={() => {
                    setSubject(subj);
                    setPage(1);
                  }}
                  className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                    subject === subj
                      ? 'border-[#1E6BF1] bg-[#EEF4FF] text-[#1E6BF1]'
                      : 'border-[#E2E8F0] bg-white text-[#475569] hover:bg-slate-50'
                  }`}
                >
                  {subj} {cnt > 0 ? `(${cnt})` : ''}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
            <div className="sm:col-span-7 flex gap-2">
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
                    if (e.key === 'Enter') {
                      setPage(1);
                      setAppliedSearch(search.trim());
                    }
                  }}
                  placeholder="Tìm kiếm tên đề, chuyên đề trong Ngân hàng đề..."
                  className="h-9 w-full rounded-md border border-[#E2E8F0] bg-white pl-9 pr-3 text-sm focus:border-[#1E6BF1] focus:outline-none"
                />
              </div>
              <Button
                variant="secondary"
                onClick={() => {
                  setPage(1);
                  setAppliedSearch(search.trim());
                }}
              >
                Tìm
              </Button>
            </div>

            <div className="sm:col-span-5">
              <select
                value={grade}
                onChange={(e) => {
                  setGrade(e.target.value);
                  setPage(1);
                }}
                aria-label="Lọc theo khối lớp"
                className="h-9 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm focus:border-[#1E6BF1] focus:outline-none"
              >
                <option value="all">Tất cả khối lớp THPT</option>
                {(meta.grades || THPT_GRADES).map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </CardBody>
      </Card>

      <ErrorBanner message={error} onRetry={loadBankExams} />

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : exams.length === 0 ? (
        <EmptyState
          icon={Database}
          title="Chưa có bộ đề công khai phù hợp"
          description="Thử thay đổi bộ lọc môn học / khối lớp, hoặc gửi đề của bạn từ mục Đề của tôi để Quản trị viên phê duyệt lên Ngân hàng đề."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {exams.map((exam) => (
            <Card key={exam._id} className="flex flex-col justify-between">
              <CardBody className="space-y-3">
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  {exam.subject && (
                    <span className="rounded border border-[#C7DBFF] bg-[#EEF4FF] px-2 py-0.5 font-medium text-[#1E6BF1]">
                      {exam.subject}
                    </span>
                  )}
                  {exam.grade && (
                    <span className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[#475569]">
                      {exam.grade}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 rounded border border-green-200 bg-green-50 px-2 py-0.5 font-medium text-[#16A34A]">
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                    Đã kiểm duyệt
                  </span>
                </div>

                <div>
                  <h3 className="text-base font-semibold text-[#0F172A]">{exam.title}</h3>
                  {exam.description && (
                    <p className="mt-1 line-clamp-2 text-xs text-[#475569]">{exam.description}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs text-[#475569]">
                  <span className="inline-flex items-center gap-1">
                    <UserCheck className="h-3.5 w-3.5 text-[#64748B]" aria-hidden="true" />
                    <span>{exam.author?.fullName || 'Giáo viên THPT'}</span>
                  </span>
                  <span>•</span>
                  <span className="font-medium text-[#0F172A]">{exam.questionsCount} câu</span>
                  <span>•</span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5 text-[#64748B]" aria-hidden="true" />
                    {exam.durationMinutes} phút
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2 border-t border-[#E2E8F0] pt-3">
                  <Button size="sm" variant="secondary" onClick={() => handlePreviewExam(exam)}>
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Xem chi tiết</span>
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={cloningId === exam._id}
                    onClick={() => handleCloneToMine(exam)}
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Lấy về Đề của tôi</span>
                  </Button>
                  <Button size="sm" onClick={() => openAssignModal(exam)}>
                    <ClipboardPlus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Giao cho lớp</span>
                  </Button>
                </div>
              </CardBody>
            </Card>
          ))}
        </div>
      )}

      {pagination.totalPages > 1 && (
        <div className="flex items-center justify-between rounded-lg border border-[#E2E8F0] bg-white px-4 py-3 text-xs text-[#475569]">
          <span>
            Trang <strong>{pagination.page}</strong> / <strong>{pagination.totalPages}</strong> (
            {pagination.total} đề công khai)
          </span>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="secondary"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Trang trước
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={page >= pagination.totalPages}
              onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
            >
              Trang sau
            </Button>
          </div>
        </div>
      )}

      {/* Preview Approved Bank Exam Modal */}
      <Modal
        isOpen={Boolean(previewExam)}
        onClose={() => setPreviewExam(null)}
        size="xl"
        title={previewExam?.title || 'Chi tiết đề trong Ngân hàng đề'}
      >
        {previewLoading ? (
          <LoadingSkeleton rows={4} />
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs text-[#475569]">
              <div>
                <span>
                  <strong>Tác giả:</strong> {previewExam?.author?.fullName || 'Giáo viên THPT'}
                </span>
                {previewExam?.reviewedAt && (
                  <span className="ml-3">
                    <strong>Duyệt lúc:</strong> {formatDateTime(previewExam.reviewedAt)}
                  </span>
                )}
              </div>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  loading={cloningId === previewExam?._id}
                  onClick={() => previewExam && handleCloneToMine(previewExam)}
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Lấy về Đề của tôi</span>
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    const target = previewExam;
                    setPreviewExam(null);
                    if (target) openAssignModal(target);
                  }}
                >
                  <ClipboardPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Giao cho lớp</span>
                </Button>
              </div>
            </div>

            <div className="max-h-[460px] space-y-3 overflow-y-auto pr-1">
              {(previewExam?.questions || []).map((q, idx) => {
                const qType = q.questionType || 'mcq';
                return (
                  <div
                    key={q._id || idx}
                    className="rounded-lg border border-[#E2E8F0] bg-white p-3.5 space-y-2.5 text-sm"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[#1E6BF1]">Câu {idx + 1}</span>
                      <span className="rounded border border-[#C7DBFF] bg-[#EEF4FF] px-2 py-0.5 text-[11px] font-medium text-[#1E6BF1]">
                        {QUESTION_TYPE_LABELS[qType] || QUESTION_TYPE_LABELS.mcq}
                      </span>
                      <span className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[11px] font-medium text-[#475569] tabular-nums">
                        {formatScore(q.points ?? 1)} điểm
                      </span>
                    </div>

                    <p className="font-medium text-[#0F172A] whitespace-pre-line">
                      <MathText text={q.content} />
                    </p>

                    {q.media?.url && <QuestionMediaBox media={q.media} compact />}

                    {qType === 'mcq' && (
                      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                        {(q.options || []).map((opt) => {
                          const isCorrect = opt.key === q.correctAnswer;
                          return (
                            <div
                              key={opt.key}
                              className={`rounded border px-2.5 py-1.5 text-xs ${
                                isCorrect
                                  ? 'border-[#16A34A] bg-green-50 font-medium text-[#16A34A]'
                                  : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]'
                              }`}
                            >
                              <strong>{opt.key}.</strong> <MathText text={opt.text} />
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
                            className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs"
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
                      <div className="rounded border border-green-200 bg-green-50/70 px-2.5 py-1.5 text-xs text-[#16A34A]">
                        <span>
                          <strong>Đáp án chuẩn:</strong>{' '}
                          <span className="font-semibold">{q.correctText || '—'}</span>
                        </span>
                        {Array.isArray(q.acceptedAnswers) && q.acceptedAnswers.length > 0 && (
                          <span className="ml-2 text-[#15803D]">
                            (Chấp nhận: {q.acceptedAnswers.join(' ; ')})
                          </span>
                        )}
                      </div>
                    )}

                    {qType === 'essay' && (
                      <div className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs text-[#475569]">
                        <strong>Hướng dẫn chấm:</strong>{' '}
                        {q.sampleAnswer ? (
                          <MathText text={q.sampleAnswer} />
                        ) : (
                          <span className="italic text-[#64748B]">Câu tự luận (giáo viên chấm tay).</span>
                        )}
                      </div>
                    )}

                    {q.explanation && (
                      <p className="text-xs text-[#475569]">
                        <strong>Lời giải:</strong> <MathText text={q.explanation} />
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </Modal>

      {/* Assign Approved Bank Exam to Class Modal */}
      <Modal
        isOpen={Boolean(assignModalExam)}
        onClose={() => !assigning && setAssignModalExam(null)}
        size="md"
        title="Giao đề từ Ngân hàng đề cho lớp"
      >
        <form onSubmit={handleAssignToClasses} className="space-y-4">
          <p className="text-xs text-[#475569]">
            Hệ thống sẽ tạo một bản sao vào mục <strong>Đề của tôi</strong> và giao ngay cho các
            lớp bạn chọn mà không làm thay đổi bản gốc trên Ngân hàng đề.
          </p>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#0F172A]">
              Tên đề giao cho học sinh
            </label>
            <input
              type="text"
              required
              value={assignTitle}
              onChange={(e) => setAssignTitle(e.target.value)}
              className="h-9 w-full rounded-md border border-[#E2E8F0] px-3 text-sm focus:border-[#1E6BF1] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#0F172A]">
              Thời gian làm bài (phút)
            </label>
            <input
              type="number"
              min={1}
              max={300}
              value={assignDuration}
              onChange={(e) => setAssignDuration(e.target.value)}
              className="h-9 w-full rounded-md border border-[#E2E8F0] px-3 text-sm focus:border-[#1E6BF1] focus:outline-none"
            />
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-medium text-[#0F172A]">
              Chọn lớp học áp dụng *
            </span>
            {classes.length === 0 ? (
              <p className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#475569]">
                Bạn chưa có lớp học nào. Hãy tạo lớp hoặc nhận chia sẻ giảng dạy trước.
              </p>
            ) : (
              <div className="max-h-44 space-y-1.5 overflow-y-auto rounded-md border border-[#E2E8F0] p-2.5">
                {classes.map((cls) => {
                  const checked = selectedClassIds.includes(cls._id);
                  return (
                    <label
                      key={cls._id}
                      className="flex cursor-pointer items-center justify-between rounded px-2 py-1 text-xs hover:bg-slate-50"
                    >
                      <span className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedClassIds((prev) =>
                              checked ? prev.filter((id) => id !== cls._id) : [...prev, cls._id]
                            )
                          }
                          className="h-4 w-4 accent-[#1E6BF1]"
                        />
                        <span className="font-medium text-[#0F172A]">{cls.name}</span>
                      </span>
                      <span className="font-mono text-[#64748B]">{cls.joinCode}</span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 border-t border-[#E2E8F0] pt-3">
            <Button
              variant="secondary"
              onClick={() => setAssignModalExam(null)}
              disabled={assigning}
            >
              Hủy
            </Button>
            <Button type="submit" loading={assigning} disabled={classes.length === 0}>
              <ClipboardPlus className="h-4 w-4" aria-hidden="true" />
              <span>Giao đề cho lớp</span>
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
