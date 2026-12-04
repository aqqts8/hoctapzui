import { Flag } from 'lucide-react';
import { Button } from '../common/Button';

export function ExamNavigatorSidebar({
  questions,
  answers,
  flaggedQuestions,
  currentIndex,
  onSelectQuestion,
  onRequestSubmit,
  submitting,
}) {
  const answeredCount = questions.filter((q) => Boolean(answers[q._id])).length;
  const flaggedSet = new Set(flaggedQuestions);

  return (
    <aside
      aria-label="Danh sách câu hỏi"
      className="lg:sticky lg:top-20 rounded-2xl border border-[#E5EAF2] bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)]"
    >
      <div className="flex items-center justify-between border-b border-[#EEF2F7] pb-3">
        <h2 className="text-sm font-semibold text-[#0F172A]">Danh sách câu hỏi</h2>
        <span className="text-xs font-medium text-[#475569] tabular-nums">
          {answeredCount}/{questions.length} đã làm
        </span>
      </div>

      <div className="mt-3 grid max-h-[calc(100vh-19rem)] grid-cols-5 gap-2 overflow-y-auto p-1">
        {questions.map((q, idx) => {
          const isCurrent = idx === currentIndex;
          const isAnswered = Boolean(answers[q._id]);
          const isFlagged = flaggedSet.has(q._id);

          let styleClass = 'border-[#E5EAF2] bg-white text-[#0F172A] hover:bg-[#F4F7FC]';
          if (isAnswered) {
            styleClass = 'border-[#1E6BF1] bg-[#1E6BF1] text-white hover:bg-[#1557CC]';
          } else if (isFlagged) {
            styleClass = 'border-[#D97706] bg-amber-50 text-[#D97706] hover:bg-amber-100';
          }

          const stateDescription = [
            isAnswered ? 'Đã trả lời' : 'Chưa trả lời',
            isFlagged ? 'Đang đánh dấu xem lại' : '',
            isCurrent ? 'Câu hiện tại' : '',
          ]
            .filter(Boolean)
            .join(', ');

          return (
            <button
              key={q._id}
              type="button"
              onClick={() => onSelectQuestion(idx)}
              aria-label={`Câu ${idx + 1}: ${stateDescription}`}
              aria-current={isCurrent ? 'step' : undefined}
              className={`relative flex h-9 items-center justify-center rounded-lg border text-xs font-semibold tabular-nums transition-colors ${styleClass} ${
                isCurrent ? 'ring-2 ring-[#0F172A] ring-offset-1' : ''
              }`}
            >
              <span>{idx + 1}</span>
              {isFlagged && (
                <span
                  aria-hidden="true"
                  className="absolute -right-1 -top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full border border-white bg-[#D97706] text-white"
                >
                  <Flag className="h-2 w-2 fill-current" />
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="mt-4 space-y-1.5 border-t border-[#EEF2F7] pt-3 text-xs text-[#475569]">
        <div className="flex items-center gap-2">
          <span className="h-3 w-3 rounded border border-[#1E6BF1] bg-[#1E6BF1]" aria-hidden="true" />
          <span>Đã trả lời</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="h-3 w-3 rounded border border-[#E5EAF2] bg-white" aria-hidden="true" />
          <span>Chưa trả lời</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="h-3 w-3 rounded border border-[#D97706] bg-amber-100" aria-hidden="true" />
          <span>Đánh dấu xem lại ({flaggedQuestions.length})</span>
        </div>
      </div>

      <Button
        onClick={onRequestSubmit}
        loading={submitting}
        className="mt-4 w-full"
        size="lg"
      >
        Nộp bài
      </Button>
    </aside>
  );
}
