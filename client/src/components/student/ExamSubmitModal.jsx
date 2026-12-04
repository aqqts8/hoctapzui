import { AlertTriangle } from 'lucide-react';
import { Button } from '../common/Button';
import { Modal } from '../common/Modal';

export function ExamSubmitModal({
  isOpen,
  onClose,
  onConfirm,
  totalQuestions,
  answeredCount,
  flaggedCount,
  loading,
}) {
  const unansweredCount = Math.max(0, totalQuestions - answeredCount);

  return (
    <Modal
      isOpen={isOpen}
      onClose={loading ? undefined : onClose}
      title="Xác nhận nộp bài"
      size="sm"
      closeOnBackdrop={!loading}
      closeOnEscape={!loading}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={loading}>
            Tiếp tục làm bài
          </Button>
          <Button onClick={onConfirm} loading={loading}>
            Nộp bài
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <p className="text-sm text-[#475569]">
          Sau khi nộp bài, bạn không thể chỉnh sửa các đáp án đã chọn cho lượt làm này.
        </p>

        <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-sm space-y-1.5">
          <div className="flex justify-between">
            <span className="text-[#475569]">Tổng số câu hỏi:</span>
            <span className="font-semibold text-[#0F172A] tabular-nums">{totalQuestions}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#475569]">Đã trả lời:</span>
            <span className="font-semibold text-[#16A34A] tabular-nums">{answeredCount}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#475569]">Chưa trả lời:</span>
            <span
              className={`font-semibold tabular-nums ${
                unansweredCount > 0 ? 'text-[#DC2626]' : 'text-[#0F172A]'
              }`}
            >
              {unansweredCount}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#475569]">Đánh dấu xem lại:</span>
            <span className="font-semibold text-[#D97706] tabular-nums">{flaggedCount}</span>
          </div>
        </div>

        {unansweredCount > 0 && (
          <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" aria-hidden="true" />
            <span>Bạn vẫn còn {unansweredCount} câu chưa chọn đáp án.</span>
          </div>
        )}
      </div>
    </Modal>
  );
}
