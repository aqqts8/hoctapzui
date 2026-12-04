import { AlertTriangle, CheckCircle2, Eye, Pencil, Trash2 } from 'lucide-react';
import { Button } from '../common/Button';
import { MathText } from '../common/MathText';

export function DuplicateReportPanel({
  report,
  checking = false,
  canEdit = true,
  onRemoveQuestion,
  onRemoveAllDuplicates,
  onFocusQuestion,
  onKeepQuestion,
  ignoredIndices = new Set(),
  title = 'Kết quả kiểm tra trùng lặp câu hỏi',
}) {
  if (checking) {
    return (
      <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs text-[#475569]">
        Đang kiểm tra trùng lặp nội bộ và đối chiếu với Ngân hàng đề...
      </div>
    );
  }

  if (!report) return null;

  const activeMatches = (report.matches || []).filter(
    (m) => !ignoredIndices.has(m.questionIndex)
  );

  if (activeMatches.length === 0) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 px-3.5 py-2.5 text-xs font-medium text-[#16A34A]">
        <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>
          Đã kiểm tra {report.totalQuestions} câu hỏi: không phát hiện trùng lặp nội bộ hoặc với
          Ngân hàng đề.
        </span>
      </div>
    );
  }

  const exactCount = activeMatches.filter((m) => m.matchType === 'exact').length;
  const similarCount = activeMatches.filter((m) => m.matchType === 'similar').length;
  const duplicateIndices = activeMatches.map((m) => m.questionIndex);

  return (
    <div className="rounded-lg border border-amber-300 bg-amber-50/70 p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" aria-hidden="true" />
          <div>
            <p className="text-sm font-semibold text-amber-950">
              {title}: phát hiện {activeMatches.length}/{report.totalQuestions} câu nghi ngờ trùng lặp
            </p>
            <p className="mt-0.5 text-xs text-amber-900">
              {exactCount > 0 && <span>{exactCount} câu trùng hoàn toàn (100%)</span>}
              {exactCount > 0 && similarCount > 0 && <span> • </span>}
              {similarCount > 0 && <span>{similarCount} câu tương đồng cao (&ge; 85%)</span>}
            </p>
          </div>
        </div>

        {canEdit && onRemoveAllDuplicates && activeMatches.length > 0 && (
          <Button
            type="button"
            size="sm"
            variant="danger-outline"
            onClick={() => onRemoveAllDuplicates(duplicateIndices)}
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Xóa nhanh {activeMatches.length} câu trùng</span>
          </Button>
        )}
      </div>

      <div className="max-h-64 overflow-y-auto space-y-2 pr-1">
        {activeMatches.map((m) => {
          const isExact = m.matchType === 'exact';
          return (
            <div
              key={`${m.questionIndex}-${m.source}`}
              className={`rounded-md border p-3 text-xs space-y-2 ${
                isExact ? 'border-red-300 bg-red-50/80' : 'border-amber-200 bg-white'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-semibold text-[#0F172A]">Câu {m.questionNumber}</span>
                  <span
                    className={`rounded border px-2 py-0.5 font-medium ${
                      isExact
                        ? 'border-red-200 bg-red-100 text-[#DC2626]'
                        : 'border-amber-200 bg-amber-100 text-[#D97706]'
                    }`}
                  >
                    {isExact ? 'Trùng 100%' : `Tương đồng ${m.similarityPercent}%`}
                  </span>
                  <span className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[#475569]">
                    {m.source === 'internal'
                      ? `Trùng với Câu ${m.conflictQuestionNumber} trong cùng đề`
                      : `Nguồn Ngân hàng đề: ${m.matchedExamTitle}`}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  {onFocusQuestion && (
                    <button
                      type="button"
                      onClick={() => onFocusQuestion(m.questionIndex)}
                      className="inline-flex items-center gap-1 rounded border border-[#E2E8F0] bg-white px-2 py-1 text-[11px] font-medium text-[#0F172A] hover:bg-slate-50"
                    >
                      {canEdit ? (
                        <Pencil className="h-3 w-3" aria-hidden="true" />
                      ) : (
                        <Eye className="h-3 w-3" aria-hidden="true" />
                      )}
                      <span>{canEdit ? 'Chỉnh sửa' : 'Xem câu'}</span>
                    </button>
                  )}
                  {canEdit && onKeepQuestion && (
                    <button
                      type="button"
                      onClick={() => onKeepQuestion(m.questionIndex)}
                      className="rounded border border-[#E2E8F0] bg-white px-2 py-1 text-[11px] font-medium text-[#475569] hover:bg-slate-50"
                    >
                      Giữ lại
                    </button>
                  )}
                  {canEdit && onRemoveQuestion && (
                    <button
                      type="button"
                      onClick={() => onRemoveQuestion(m.questionIndex)}
                      className="inline-flex items-center gap-1 rounded border border-red-200 bg-white px-2 py-1 text-[11px] font-medium text-[#DC2626] hover:bg-red-50"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                      <span>Xóa</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="rounded border border-[#E2E8F0] bg-white/90 p-2">
                  <p className="mb-0.5 text-[11px] font-medium text-[#475569]">Câu trong đề:</p>
                  <p className="text-[#0F172A] line-clamp-3">
                    <MathText text={m.questionContent} />
                  </p>
                </div>
                <div className="rounded border border-[#E2E8F0] bg-[#F8FAFC] p-2">
                  <p className="mb-0.5 text-[11px] font-medium text-[#475569]">
                    Câu gốc đối chiếu ({m.matchedExamTitle}):
                  </p>
                  <p className="text-[#0F172A] line-clamp-3">
                    <MathText text={m.matchedContent} />
                  </p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

