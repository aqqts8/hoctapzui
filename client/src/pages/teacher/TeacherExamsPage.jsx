import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  BarChart3,
  ClipboardList,
  Copy,
  Database,
  Globe,
  Lock,
  MessageSquareWarning,
  Pencil,
  Plus,
  QrCode,
  Send,
  Trash2,
  Undo2,
} from 'lucide-react';
import { classApi } from '../../api/classApi';
import { examApi } from '../../api/examApi';
import { getApiErrorMessage } from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import { formatDateTime } from '../../utils/format';
import { getExamStatusMeta } from '../../utils/examStatusMeta';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { ConfirmModal } from '../../components/common/ConfirmModal';
import { EmptyState } from '../../components/common/EmptyState';
import { ErrorBanner } from '../../components/common/ErrorBanner';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { Modal } from '../../components/common/Modal';
import { PageHeader } from '../../components/common/PageHeader';
import { ShareLinkQrModal } from '../../components/common/ShareLinkQrModal';
import { DuplicateReportPanel } from '../../components/teacher/DuplicateReportPanel';

const STATUS_TABS = [
  { id: 'all', label: 'Tất cả' },
  { id: 'private', label: 'Riêng tư' },
  { id: 'pending', label: 'Chờ duyệt' },
  { id: 'approved', label: 'Đã lên Ngân hàng đề' },
  { id: 'rejected', label: 'Bị từ chối' },
];

export function TeacherExamsPage() {
  const toast = useToast();
  const navigate = useNavigate();

  const [exams, setExams] = useState([]);
  const [classes, setClasses] = useState([]);
  const [selectedClassId, setSelectedClassId] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [cloningId, setCloningId] = useState('');
  const [withdrawingId, setWithdrawingId] = useState('');
  const [togglingPublicId, setTogglingPublicId] = useState('');
  const [deletingExam, setDeletingExam] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [shareExam, setShareExam] = useState(null);

  // Rejection reason modal
  const [rejectionExam, setRejectionExam] = useState(null);

  // Submit for review + pre-flight duplicate check modal
  const [submitModalExam, setSubmitModalExam] = useState(null);
  const [submitFullExam, setSubmitFullExam] = useState(null);
  const [submitDupReport, setSubmitDupReport] = useState(null);
  const [checkingSubmit, setCheckingSubmit] = useState(false);
  const [submittingReview, setSubmittingReview] = useState(false);
  const [cleaningDups, setCleaningDups] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [clsRes, examRes] = await Promise.all([
        classApi.getAll(),
        examApi.getAll({
          ...(selectedClassId ? { classId: selectedClassId } : {}),
          ...(statusFilter !== 'all' ? { status: statusFilter } : {}),
        }),
      ]);
      setClasses(clsRes?.classes || []);
      setExams(examRes?.exams || []);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Không thể tải danh sách Đề của tôi.'));
    } finally {
      setLoading(false);
    }
  }, [selectedClassId, statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleTogglePublic = async (exam) => {
    setTogglingPublicId(exam._id);
    try {
      const nextVal = !exam.isPublic;
      const res = await examApi.togglePublic(exam._id, nextVal);
      setExams((prev) =>
        prev.map((item) =>
          item._id === exam._id ? { ...item, isPublic: Boolean(res?.exam?.isPublic ?? nextVal) } : item
        )
      );
      toast.success(
        res?.message ||
          (nextVal
            ? 'Đã mở công khai bài kiểm tra cho học sinh tự do.'
            : 'Đã chuyển về chế độ riêng trong lớp.')
      );
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể thay đổi chế độ công khai của đề thi.'));
    } finally {
      setTogglingPublicId('');
    }
  };

  const handleClone = async (exam) => {
    setCloningId(exam._id);
    try {
      const data = await examApi.clone(exam._id);
      toast.success(`Đã nhân bản "${data?.exam?.title || exam.title}" về Đề của tôi.`);
      if (data?.exam?._id) {
        navigate(`/teacher/exams/${data.exam._id}/edit`);
      } else {
        await loadData();
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể nhân bản đề thi.'));
    } finally {
      setCloningId('');
    }
  };

  const handleWithdrawReview = async (exam) => {
    setWithdrawingId(exam._id);
    try {
      const res = await examApi.withdrawReview(exam._id);
      toast.success(res?.message || 'Đã rút đề về trạng thái riêng tư.');
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể rút đề khỏi hàng chờ duyệt.'));
    } finally {
      setWithdrawingId('');
    }
  };

  const handleDelete = async () => {
    if (!deletingExam) return;
    setDeleting(true);
    try {
      await examApi.remove(deletingExam._id);
      toast.success(`Đã xóa đề "${deletingExam.title}".`);
      setDeletingExam(null);
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể xóa đề thi.'));
    } finally {
      setDeleting(false);
    }
  };

  const openSubmitReviewModal = async (exam) => {
    if (!String(exam.subject || '').trim()) {
      toast.error('Đề chưa chọn Môn học. Vui lòng bấm Sửa để chọn Môn học trước khi gửi duyệt.');
      navigate(`/teacher/exams/${exam._id}/edit`);
      return;
    }

    setSubmitModalExam(exam);
    setSubmitFullExam(null);
    setSubmitDupReport(null);
    setCheckingSubmit(true);

    try {
      const detailRes = await examApi.getById(exam._id);
      const fullExam = detailRes?.exam;
      setSubmitFullExam(fullExam);

      if (fullExam?.questions?.length > 0) {
        const dupRes = await examApi.checkDuplicates({
          questions: fullExam.questions,
          subject: fullExam.subject || exam.subject || '',
          examId: exam._id,
        });
        setSubmitDupReport(dupRes?.report || null);
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể kiểm tra trùng lặp câu hỏi trước khi gửi.'));
    } finally {
      setCheckingSubmit(false);
    }
  };

  const handleRemoveDupsBeforeSubmit = async (indices) => {
    if (!submitFullExam) return;
    const removeSet = new Set(indices);
    const remaining = (submitFullExam.questions || []).filter((_, idx) => !removeSet.has(idx));
    if (remaining.length === 0) {
      toast.error('Không thể xóa hết toàn bộ câu hỏi trong đề.');
      return;
    }

    setCleaningDups(true);
    try {
      const updateRes = await examApi.update(submitFullExam._id, {
        questions: remaining.map((q) => ({
          content: q.content,
          options: q.options,
          correctAnswer: q.correctAnswer,
          explanation: q.explanation || '',
        })),
      });
      const updatedExam = updateRes?.exam;
      setSubmitFullExam(updatedExam);

      const dupRes = await examApi.checkDuplicates({
        questions: updatedExam.questions,
        subject: updatedExam.subject || '',
        examId: updatedExam._id,
      });
      setSubmitDupReport(dupRes?.report || null);
      toast.success(`Đã xóa nhanh ${removeSet.size} câu bị trùng khỏi đề.`);
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể cập nhật đề sau khi xóa câu trùng.'));
    } finally {
      setCleaningDups(false);
    }
  };

  const handleConfirmSubmitReview = async () => {
    if (!submitModalExam) return;
    setSubmittingReview(true);
    try {
      const res = await examApi.submitForReview(submitModalExam._id);
      toast.success(
        res?.message || 'Đã gửi đề lên Ngân hàng đề, đang chờ Quản trị viên xét duyệt.'
      );
      setSubmitModalExam(null);
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể gửi đề lên Ngân hàng đề.'));
    } finally {
      setSubmittingReview(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Đề của tôi"
        subtitle="Lưu trữ đề kiểm tra riêng tư, nhập từ tài liệu, giao cho lớp học và gửi đóng góp lên Ngân hàng đề"
        actions={
          <>
            <select
              aria-label="Lọc theo lớp học"
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="h-9 rounded-md border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
            >
              <option value="">Tất cả lớp học</option>
              {classes.map((cls) => (
                <option key={cls._id} value={cls._id}>
                  {cls.name}
                </option>
              ))}
            </select>
            <Link to="/teacher/question-bank">
              <Button variant="secondary">
                <Database className="h-4 w-4" aria-hidden="true" />
                <span>Ngân hàng đề</span>
              </Button>
            </Link>
            <Link to="/teacher/exams/new">
              <Button>
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Tạo đề mới</span>
              </Button>
            </Link>
          </>
        }
      />

      {/* Status Tabs */}
      <div className="flex flex-wrap items-center gap-1.5">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setStatusFilter(tab.id)}
            className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
              statusFilter === tab.id
                ? 'border-[#1E6BF1] bg-[#EEF4FF] text-[#1E6BF1]'
                : 'border-[#E2E8F0] bg-white text-[#475569] hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <ErrorBanner message={error} onRetry={loadData} />

      {loading ? (
        <LoadingSkeleton rows={5} />
      ) : exams.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="Chưa có đề nào phù hợp"
          description="Hãy tạo đề mới, import từ tài liệu Word/PDF/Excel hoặc lấy bộ đề đã duyệt từ Ngân hàng đề về Đề của tôi."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Link to="/teacher/question-bank">
                <Button variant="secondary">
                  <Database className="h-4 w-4" aria-hidden="true" />
                  <span>Khám phá Ngân hàng đề</span>
                </Button>
              </Link>
              <Link to="/teacher/exams/new">
                <Button>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Tạo đề mới</span>
                </Button>
              </Link>
            </div>
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="w-full overflow-x-auto">
            <table className="w-full min-w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569] whitespace-nowrap">
                  <th className="px-4 py-3">Tên đề thi</th>
                  <th className="px-4 py-3">Trạng thái duyệt</th>
                  <th className="px-4 py-3">Lớp áp dụng</th>
                  <th className="px-4 py-3">Quy mô</th>
                  <th className="px-4 py-3">Lượt làm</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {exams.map((exam) => {
                  const classNames =
                    exam.classes?.map((c) => c.name) ||
                    (exam.classIds || [])
                      .map((cid) => {
                        if (typeof cid === 'object' && cid?.name) return cid.name;
                        const found = classes.find((c) => c._id === cid);
                        return found?.name;
                      })
                      .filter(Boolean);
                  const questionsCount = exam.questionsCount ?? exam.questions?.length ?? 0;
                  const attemptsCount = exam.attemptsCount ?? exam.submissionsCount ?? 0;
                  const status = exam.status || 'private';
                  const statusMeta = getExamStatusMeta(status);
                  const isLocked = status === 'pending' || status === 'approved';
                  const dupCount = exam.duplicateReport?.duplicateCount || 0;

                  return (
                    <tr key={exam._id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3.5 max-w-[280px]">
                        <Link
                          to={`/teacher/exams/${exam._id}/${isLocked ? 'edit' : 'edit'}`}
                          className="font-medium text-[#0F172A] hover:text-[#1E6BF1] line-clamp-2"
                        >
                          {exam.title}
                        </Link>
                        {(exam.grade || exam.subject) && (
                          <p className="mt-0.5 text-xs text-[#475569]">
                            {[exam.grade, exam.subject].filter(Boolean).join(' • ')}
                          </p>
                        )}
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="flex flex-col items-start gap-1">
                          <span
                            className={`inline-flex items-center gap-1 whitespace-nowrap rounded border px-2 py-0.5 text-xs font-medium ${statusMeta.badgeClass}`}
                          >
                            {isLocked && <Lock className="h-3 w-3" aria-hidden="true" />}
                            {statusMeta.label}
                          </span>

                          {dupCount > 0 && (status === 'pending' || status === 'rejected') && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#D97706]">
                              <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                              Nghi trùng {dupCount} câu
                            </span>
                          )}

                          {status === 'rejected' && (
                            <button
                              type="button"
                              onClick={() => setRejectionExam(exam)}
                              className="inline-flex items-center gap-1 text-xs font-medium text-[#DC2626] hover:underline"
                            >
                              <MessageSquareWarning className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Xem lý do</span>
                            </button>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="flex flex-col items-start gap-1.5">
                          <div className="flex flex-wrap gap-1">
                            {classNames.length > 0 ? (
                              classNames.map((name, i) => (
                                <span
                                  key={i}
                                  className="inline-block rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-xs text-[#475569]"
                                >
                                  {name}
                                </span>
                              ))
                            ) : (
                              <span className="text-xs text-[#64748B]">
                                {exam.isPublic ? 'Tất cả học sinh tự do' : 'Chưa giao lớp'}
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            disabled={togglingPublicId === exam._id}
                            onClick={() => handleTogglePublic(exam)}
                            className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                              exam.isPublic
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                : 'border-[#E2E8F0] bg-white text-[#475569] hover:bg-slate-50'
                            }`}
                            title={
                              exam.isPublic
                                ? 'Đang công khai (bấm để tắt công khai)'
                                : 'Đang riêng tư theo lớp (bấm để mở công khai cho mọi học sinh)'
                            }
                          >
                            {exam.isPublic ? (
                              <>
                                <Globe className="h-3 w-3" aria-hidden="true" />
                                <span>Công khai</span>
                              </>
                            ) : (
                              <>
                                <Lock className="h-3 w-3" aria-hidden="true" />
                                <span>Riêng trong lớp</span>
                              </>
                            )}
                          </button>
                        </div>
                      </td>

                      <td className="px-4 py-3.5 text-xs text-[#475569] tabular-nums whitespace-nowrap">
                        <p className="font-medium text-[#0F172A]">{questionsCount} câu</p>
                        <p>{exam.durationMinutes} phút</p>
                      </td>

                      <td className="px-4 py-3.5 text-xs text-[#475569] tabular-nums whitespace-nowrap">
                        <p>{attemptsCount} lượt</p>
                        <p>{exam.closeAt ? formatDateTime(exam.closeAt) : 'Không hạn'}</p>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          {(status === 'private' || status === 'rejected') && (
                            <Button
                              size="sm"
                              onClick={() => openSubmitReviewModal(exam)}
                              title="Kiểm tra trùng lặp & gửi lên Ngân hàng đề"
                            >
                              <Send className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>
                                {status === 'rejected'
                                  ? 'Gửi lại Ngân hàng đề'
                                  : 'Gửi lên Ngân hàng đề'}
                              </span>
                            </Button>
                          )}

                          {status === 'pending' && (
                            <Button
                              size="sm"
                              variant="secondary"
                              loading={withdrawingId === exam._id}
                              onClick={() => handleWithdrawReview(exam)}
                              title="Rút khỏi hàng chờ duyệt"
                            >
                              <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Rút duyệt</span>
                            </Button>
                          )}

                          {(classNames.length > 0 || exam.isPublic || attemptsCount > 0) && (
                            <>
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => setShareExam(exam)}
                                title="Tạo link & mã QR làm bài"
                              >
                                <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>QR / Link</span>
                              </Button>
                              <Link to={`/teacher/exams/${exam._id}/results`}>
                                <Button variant="secondary" size="sm" title="Xem bảng điểm">
                                  <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Bảng điểm</span>
                                </Button>
                              </Link>
                            </>
                          )}

                          <Button
                            variant="secondary"
                            size="sm"
                            loading={cloningId === exam._id}
                            onClick={() => handleClone(exam)}
                            title={
                              isLocked
                                ? 'Nhân bản thành bản mới để sửa/giao lớp'
                                : 'Nhân bản đề'
                            }
                          >
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            {isLocked && <span>Nhân bản</span>}
                          </Button>

                          {!isLocked && (
                            <Link to={`/teacher/exams/${exam._id}/edit`}>
                              <Button
                                variant="secondary"
                                size="sm"
                                title="Chỉnh sửa"
                                aria-label={`Chỉnh sửa đề ${exam.title}`}
                              >
                                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                              </Button>
                            </Link>
                          )}

                          {status !== 'approved' && (
                            <Button
                              variant="danger-outline"
                              size="sm"
                              onClick={() => setDeletingExam(exam)}
                              title="Xóa đề"
                              aria-label={`Xóa đề ${exam.title}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Submit Review Modal with Duplicate Check */}
      <Modal
        isOpen={Boolean(submitModalExam)}
        onClose={() => !submittingReview && setSubmitModalExam(null)}
        size="lg"
        title={`Gửi "${submitModalExam?.title || ''}" lên Ngân hàng đề`}
      >
        <div className="space-y-4">
          <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs text-[#475569]">
            <p>
              <strong>Môn học:</strong> {submitModalExam?.subject || 'Chưa phân loại'} •{' '}
              <strong>Khối lớp:</strong> {submitModalExam?.grade || 'Chưa phân loại'} •{' '}
              <strong>Số câu:</strong>{' '}
              {submitFullExam?.questions?.length ?? submitModalExam?.questionsCount ?? 0} câu
            </p>
            <p className="mt-1">
              Sau khi gửi, đề sẽ chuyển sang trạng thái <strong>Chờ duyệt</strong> để Quản trị viên
              thẩm định và khóa chỉnh sửa trực tiếp bản đang duyệt.
            </p>
          </div>

          <DuplicateReportPanel
            report={submitDupReport}
            checking={checkingSubmit}
            canEdit={!submitFullExam?.hasAttempts && !cleaningDups}
            onRemoveQuestion={(idx) => handleRemoveDupsBeforeSubmit([idx])}
            onRemoveAllDuplicates={handleRemoveDupsBeforeSubmit}
            onFocusQuestion={() => {
              const targetId = submitModalExam?._id;
              setSubmitModalExam(null);
              if (targetId) navigate(`/teacher/exams/${targetId}/edit`);
            }}
            title="Kiểm tra trùng lặp trước khi gửi duyệt"
          />

          <div className="flex flex-wrap justify-end gap-2 border-t border-[#E2E8F0] pt-3">
            <Button
              variant="secondary"
              onClick={() => {
                const targetId = submitModalExam?._id;
                setSubmitModalExam(null);
                if (targetId) navigate(`/teacher/exams/${targetId}/edit`);
              }}
              disabled={submittingReview}
            >
              Chỉnh sửa đề trước
            </Button>
            <Button
              variant="secondary"
              onClick={() => setSubmitModalExam(null)}
              disabled={submittingReview}
            >
              Đóng
            </Button>
            <Button
              onClick={handleConfirmSubmitReview}
              loading={submittingReview}
              disabled={checkingSubmit || cleaningDups}
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              <span>Xác nhận gửi lên Ngân hàng đề</span>
            </Button>
          </div>
        </div>
      </Modal>

      {/* Rejection Reason Modal */}
      <Modal
        isOpen={Boolean(rejectionExam)}
        onClose={() => setRejectionExam(null)}
        size="md"
        title="Phản hồi từ chối từ Quản trị viên"
      >
        <div className="space-y-4 text-sm">
          <div className="rounded-md border border-red-200 bg-red-50 p-3.5 text-[#DC2626]">
            <p className="font-semibold">Lý do từ chối:</p>
            <p className="mt-1 text-red-900">
              {rejectionExam?.rejectionReason || 'Không có ghi chú chi tiết.'}
            </p>
          </div>

          {rejectionExam?.reviewedAt && (
            <p className="text-xs text-[#475569]">
              Thời gian xét duyệt: {formatDateTime(rejectionExam.reviewedAt)}
            </p>
          )}

          <div className="flex justify-end gap-2 border-t border-[#E2E8F0] pt-3">
            <Button variant="secondary" onClick={() => setRejectionExam(null)}>
              Đóng
            </Button>
            <Button
              onClick={() => {
                const targetId = rejectionExam?._id;
                setRejectionExam(null);
                if (targetId) navigate(`/teacher/exams/${targetId}/edit`);
              }}
            >
              <Pencil className="h-4 w-4" aria-hidden="true" />
              <span>Mở chỉnh sửa & gửi lại</span>
            </Button>
          </div>
        </div>
      </Modal>

      <ConfirmModal
        isOpen={Boolean(deletingExam)}
        onClose={() => setDeletingExam(null)}
        onConfirm={handleDelete}
        title="Xác nhận xóa đề thi"
        message={`Bạn có chắc muốn xóa đề "${deletingExam?.title}" khỏi Đề của tôi? Tất cả bài làm của học sinh liên quan cũng sẽ bị xóa.`}
        confirmLabel="Xóa đề"
        confirmVariant="danger"
        loading={deleting}
      />

      <ShareLinkQrModal
        isOpen={Boolean(shareExam)}
        onClose={() => setShareExam(null)}
        title={`Link & QR làm bài: ${shareExam?.title || ''}`}
        subtitle={
          shareExam?.isPublic
            ? `Đề công khai cho thí sinh tự do${
                (shareExam?.classes || []).length > 0
                  ? ` • Lớp được giao: ${shareExam.classes.map((c) => c.name).join(', ')}`
                  : ''
              }`
            : `Giao cho: ${(shareExam?.classes || []).map((c) => c.name).join(', ') || 'Chưa giao lớp'}`
        }
        shareUrl={
          shareExam?._id
            ? `${window.location.origin}${
                shareExam.isPublic
                  ? `/exams/${shareExam._id}/take`
                  : `/student/exams/${shareExam._id}/take`
              }`
            : ''
        }
        fileName={`qr-de-${shareExam?._id || 'thi'}.png`}
        note={
          shareExam?.isPublic
            ? 'Mọi học sinh quét QR hoặc mở link đều có thể làm bài: chỉ cần điền Họ tên, Lớp, Trường học (nếu chưa đăng nhập) hoặc dùng tài khoản sẵn có.'
            : 'Học sinh quét QR hoặc mở link -> đăng nhập tài khoản Học sinh thuộc lớp được giao để bắt đầu làm bài.'
        }
      />
    </div>
  );
}
