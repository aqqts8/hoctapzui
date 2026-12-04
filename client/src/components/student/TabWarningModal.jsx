import { AlertTriangle, Maximize2 } from 'lucide-react';
import { Button } from '../common/Button';
import { Modal } from '../common/Modal';

export function TabWarningModal({
  isOpen,
  onClose,
  tabSwitchCount,
  maxTabSwitches,
  requireFullscreen = false,
  onReenterFullscreen,
}) {
  const hasLimit = Number(maxTabSwitches) >= 1;

  const handleContinue = () => {
    if (requireFullscreen && onReenterFullscreen) {
      onReenterFullscreen();
    }
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Cảnh báo rời khỏi màn hình làm bài"
      size="sm"
      closeOnBackdrop={false}
      footer={
        <Button onClick={handleContinue} variant="primary">
          {requireFullscreen && <Maximize2 className="h-4 w-4" aria-hidden="true" />}
          <span>
            {requireFullscreen ? 'Quay lại Toàn màn hình & Tiếp tục' : 'Tôi đã hiểu, tiếp tục làm bài'}
          </span>
        </Button>
      }
    >
      <div className="space-y-3">
        <div className="flex items-start gap-3 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-[#DC2626]">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">Phát hiện hành vi rời khỏi màn hình làm bài!</p>
            <p className="mt-1 text-xs leading-relaxed">
              Vui lòng không chuyển tab, thu nhỏ trình duyệt, mở cửa sổ khác hoặc thoát chế độ toàn
              màn hình trong khi làm bài kiểm tra.
            </p>
          </div>
        </div>

        <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2.5 text-sm">
          <div className="flex items-center justify-between">
            <span className="text-[#475569]">Số lần vi phạm đã ghi nhận:</span>
            <span className="font-semibold text-[#DC2626] tabular-nums">
              {hasLimit ? `${tabSwitchCount} / ${maxTabSwitches}` : `${tabSwitchCount} lần`}
            </span>
          </div>
          {hasLimit ? (
            <p className="mt-1 text-xs text-[#475569]">
              Nếu vượt quá {maxTabSwitches} lần, hệ thống sẽ tự động nộp bài của bạn.
            </p>
          ) : (
            <p className="mt-1 text-xs text-[#475569]">
              Hệ thống đã ghi nhận vào nhật ký làm bài để báo cáo giáo viên.
            </p>
          )}
        </div>
      </div>
    </Modal>
  );
}
