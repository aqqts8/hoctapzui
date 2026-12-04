import { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ImagePlus,
  Music,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { uploadApi } from '../../api/uploadApi';
import { getApiErrorMessage } from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import { MathText } from '../common/MathText';
import { QuestionMediaBox } from '../common/QuestionMediaBox';

export const QUESTION_TYPE_OPTIONS = [
  { value: 'mcq', label: 'Trắc nghiệm 4 chọn' },
  { value: 'true_false', label: 'Đúng/Sai 4 ý (THPT 2025)' },
  { value: 'short_answer', label: 'Trả lời ngắn' },
  { value: 'essay', label: 'Tự luận' },
];

const DEFAULT_SUB_QUESTIONS = [
  { key: 'a', text: '', isTrue: false },
  { key: 'b', text: '', isTrue: false },
  { key: 'c', text: '', isTrue: false },
  { key: 'd', text: '', isTrue: false },
];

function hasLatex(text) {
  return /\$|\\\[|\\\(/.test(String(text || ''));
}

export function QuestionCardEditor({
  question,
  index,
  total,
  locked,
  duplicateMatch = null,
  onChange,
  onMove,
  onRemove,
}) {
  const toast = useToast();
  const mediaInputRef = useRef(null);
  const [uploadingMedia, setUploadingMedia] = useState(false);

  const qType = question.questionType || 'mcq';
  const points = question.points ?? 1;
  const subQuestions =
    Array.isArray(question.subQuestions) && question.subQuestions.length === 4
      ? question.subQuestions
      : DEFAULT_SUB_QUESTIONS.map((s) => {
          const found = (question.subQuestions || []).find((item) => item.key === s.key);
          return found ? { ...s, ...found } : { ...s };
        });
  const acceptedAnswers = Array.isArray(question.acceptedAnswers) ? question.acceptedAnswers : [];

  const handleTypeChange = (nextType) => {
    const next = {
      ...question,
      questionType: nextType,
      points: Number(question.points) > 0 ? question.points : 1,
    };
    if (nextType === 'mcq' && (!Array.isArray(next.options) || next.options.length < 2 || next.options.length > 4)) {
      next.options = [
        { key: 'A', text: '' },
        { key: 'B', text: '' },
        { key: 'C', text: '' },
        { key: 'D', text: '' },
      ];
      next.correctAnswer = next.correctAnswer || 'A';
    }
    if (nextType === 'true_false' && (!Array.isArray(next.subQuestions) || next.subQuestions.length !== 4)) {
      next.subQuestions = DEFAULT_SUB_QUESTIONS.map((s) => ({ ...s }));
    }
    if (nextType === 'short_answer') {
      next.correctText = next.correctText ?? '';
      next.acceptedAnswers = Array.isArray(next.acceptedAnswers) ? next.acceptedAnswers : [];
    }
    if (nextType === 'essay') {
      next.sampleAnswer = next.sampleAnswer ?? '';
    }
    onChange(index, next);
  };

  const handleOptionChange = (key, text) => {
    const nextOptions = question.options.map((opt) =>
      opt.key === key ? { ...opt, text } : opt
    );
    onChange(index, { ...question, options: nextOptions });
  };

  const handleSubQuestionChange = (key, patch) => {
    const nextSubs = subQuestions.map((sub) =>
      sub.key === key ? { ...sub, ...patch } : sub
    );
    onChange(index, { ...question, subQuestions: nextSubs });
  };

  const handleMediaFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (e.target) e.target.value = '';
    if (!file) return;

    if (file.size > 15 * 1024 * 1024) {
      toast.error('Tệp hình ảnh / âm thanh vượt quá giới hạn 15MB.');
      return;
    }

    setUploadingMedia(true);
    try {
      const res = await uploadApi.uploadMedia(file);
      if (!res?.media?.url) {
        throw new Error('Phản hồi tải tệp không hợp lệ.');
      }
      onChange(index, {
        ...question,
        media: {
          type: res.media.type,
          url: res.media.url,
          publicId: res.media.publicId || '',
          fileName: res.media.fileName || file.name,
        },
      });
      toast.success('Đã tải tệp đính kèm câu hỏi.');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể tải tệp hình ảnh/âm thanh lên.'));
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleRemoveMedia = () => {
    onChange(index, { ...question, media: null });
  };

  const borderClass =
    duplicateMatch?.matchType === 'exact'
      ? 'border-red-300 bg-red-50/20'
      : duplicateMatch
        ? 'border-amber-300 bg-amber-50/20'
        : 'border-[#E2E8F0] bg-white';

  return (
    <div id={`exam-q-card-${index}`} className={`rounded-lg border p-4 ${borderClass}`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold text-[#0F172A]">Câu {index + 1}</span>
          {duplicateMatch && (
            <span
              className={`rounded border px-2 py-0.5 text-[11px] font-medium ${
                duplicateMatch.matchType === 'exact'
                  ? 'border-red-200 bg-red-50 text-[#DC2626]'
                  : 'border-amber-200 bg-amber-50 text-[#D97706]'
              }`}
            >
              {duplicateMatch.matchType === 'exact'
                ? 'Trùng 100%'
                : `Tương đồng ${duplicateMatch.similarityPercent}%`}{' '}
              ({duplicateMatch.matchedExamTitle})
            </span>
          )}
        </div>

        {!locked && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onMove(index, -1)}
              disabled={index === 0}
              aria-label={`Di chuyển câu ${index + 1} lên`}
              className="rounded border border-[#E2E8F0] p-1.5 text-[#475569] hover:bg-slate-50 disabled:opacity-40"
            >
              <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onMove(index, 1)}
              disabled={index === total - 1}
              aria-label={`Di chuyển câu ${index + 1} xuống`}
              className="rounded border border-[#E2E8F0] p-1.5 text-[#475569] hover:bg-slate-50 disabled:opacity-40"
            >
              <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onRemove(index)}
              aria-label={`Xóa câu ${index + 1}`}
              className="rounded border border-red-200 p-1.5 text-[#DC2626] hover:bg-red-50"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {/* Question Type & Points Row */}
      <div className="mb-3 grid grid-cols-1 gap-2.5 sm:grid-cols-12">
        <div className="sm:col-span-8">
          <label
            htmlFor={`q-type-${index}`}
            className="mb-1 block text-xs font-medium text-[#475569]"
          >
            Loại câu hỏi
          </label>
          <select
            id={`q-type-${index}`}
            disabled={locked}
            value={qType}
            onChange={(e) => handleTypeChange(e.target.value)}
            className="h-9 w-full rounded-md border border-[#E2E8F0] bg-white px-2.5 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none disabled:bg-[#F8FAFC] disabled:text-[#475569]"
          >
            {QUESTION_TYPE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-4">
          <label
            htmlFor={`q-points-${index}`}
            className="mb-1 block text-xs font-medium text-[#475569]"
          >
            Điểm câu
          </label>
          <input
            id={`q-points-${index}`}
            type="number"
            min={0.1}
            max={100}
            step="any"
            disabled={locked}
            value={points}
            onChange={(e) => {
              const raw = e.target.value;
              onChange(index, {
                ...question,
                points: raw === '' ? '' : Number(raw),
              });
            }}
            className="h-9 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] tabular-nums focus:border-[#1E6BF1] focus:outline-none disabled:bg-[#F8FAFC] disabled:text-[#475569]"
          />
        </div>
      </div>

      <div className="space-y-3">
        {/* Question Content */}
        <div>
          <label
            htmlFor={`q-content-${index}`}
            className="mb-1 block text-xs font-medium text-[#475569]"
          >
            Nội dung câu hỏi
          </label>
          <textarea
            id={`q-content-${index}`}
            rows={2}
            disabled={locked}
            value={question.content}
            onChange={(e) => onChange(index, { ...question, content: e.target.value })}
            placeholder="Nhập nội dung câu hỏi (hỗ trợ LaTeX như $x^2 + 1$)..."
            className="w-full rounded-md border border-[#E2E8F0] bg-white p-2.5 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none disabled:bg-[#F8FAFC] disabled:text-[#475569]"
          />
          {hasLatex(question.content) && (
            <div className="mt-1 rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs text-[#0F172A]">
              <span className="mr-1.5 font-medium text-[#475569]">Xem trước:</span>
              <MathText text={question.content} />
            </div>
          )}
        </div>

        {/* Media Attachment Upload & Preview */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#475569]">
              Hình ảnh / Âm thanh đính kèm (tùy chọn)
            </span>
            {!locked && (
              <div className="flex items-center gap-2">
                <input
                  ref={mediaInputRef}
                  type="file"
                  accept=".png,.jpg,.jpeg,.webp,.gif,.mp3,.wav,.ogg,.m4a"
                  disabled={uploadingMedia}
                  onChange={handleMediaFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingMedia}
                  onClick={() => mediaInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1 text-xs font-medium text-[#0F172A] hover:bg-slate-50 disabled:opacity-50"
                >
                  <ImagePlus className="h-3.5 w-3.5 text-[#1E6BF1]" aria-hidden="true" />
                  <Music className="h-3.5 w-3.5 text-[#1E6BF1]" aria-hidden="true" />
                  <span>
                    {uploadingMedia
                      ? 'Đang tải lên...'
                      : question.media?.url
                        ? 'Đổi ảnh / audio'
                        : 'Tải ảnh / audio'}
                  </span>
                </button>
                {question.media?.url && (
                  <button
                    type="button"
                    onClick={handleRemoveMedia}
                    className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-[#DC2626] hover:bg-red-50"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Gỡ tệp</span>
                  </button>
                )}
              </div>
            )}
          </div>
          {question.media?.url && <QuestionMediaBox media={question.media} compact />}
        </div>

        {/* Type-Specific Inputs */}
        {qType === 'mcq' && (
          <fieldset disabled={locked} className="space-y-2">
            <legend className="text-xs font-medium text-[#475569]">
              Các phương án và đáp án đúng
            </legend>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {(question.options || []).map((opt) => {
                const isCorrect = question.correctAnswer === opt.key;
                return (
                  <div key={opt.key} className="space-y-1">
                    <div
                      className={`flex items-center gap-2 rounded-md border px-2.5 py-1.5 ${
                        isCorrect
                          ? 'border-[#16A34A] bg-green-50/50'
                          : 'border-[#E2E8F0] bg-white'
                      }`}
                    >
                      <input
                        type="radio"
                        name={`correct-q-${index}`}
                        id={`q-${index}-opt-${opt.key}`}
                        checked={isCorrect}
                        onChange={() => onChange(index, { ...question, correctAnswer: opt.key })}
                        aria-label={`Chọn đáp án ${opt.key} là đáp án đúng cho câu ${index + 1}`}
                        className="h-4 w-4 shrink-0 accent-[#16A34A]"
                      />
                      <span className="w-5 shrink-0 text-xs font-semibold text-[#0F172A]">
                        {opt.key}.
                      </span>
                      <input
                        type="text"
                        value={opt.text}
                        onChange={(e) => handleOptionChange(opt.key, e.target.value)}
                        placeholder={`Nội dung đáp án ${opt.key}`}
                        aria-label={`Nội dung đáp án ${opt.key} câu ${index + 1}`}
                        className="h-8 w-full min-w-0 bg-transparent text-sm text-[#0F172A] focus:outline-none disabled:text-[#475569]"
                      />
                    </div>
                    {hasLatex(opt.text) && (
                      <div className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-1 text-xs text-[#0F172A]">
                        <MathText text={opt.text} />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </fieldset>
        )}

        {qType === 'true_false' && (
          <fieldset disabled={locked} className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <legend className="text-xs font-medium text-[#475569]">
                4 mệnh đề Đúng/Sai (a, b, c, d)
              </legend>
              <span className="text-[11px] text-[#64748B]">
                THPT 2025: đúng 1 ý = 10%, 2 ý = 25%, 3 ý = 50%, 4 ý = 100%
              </span>
            </div>
            <div className="space-y-2">
              {subQuestions.map((sub) => (
                <div key={sub.key} className="space-y-1">
                  <div className="flex flex-col gap-2 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-2 sm:flex-row sm:items-center">
                    <div className="flex flex-1 items-center gap-2 min-w-0">
                      <span className="w-5 shrink-0 text-xs font-semibold text-[#1E6BF1]">
                        {sub.key})
                      </span>
                      <input
                        type="text"
                        value={sub.text}
                        onChange={(e) =>
                          handleSubQuestionChange(sub.key, { text: e.target.value })
                        }
                        placeholder={`Nhập nội dung ý ${sub.key}...`}
                        aria-label={`Nội dung ý ${sub.key} câu ${index + 1}`}
                        className="h-8 w-full min-w-0 rounded border border-[#E2E8F0] bg-white px-2.5 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none disabled:bg-[#F8FAFC] disabled:text-[#475569]"
                      />
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        disabled={locked}
                        onClick={() => handleSubQuestionChange(sub.key, { isTrue: true })}
                        aria-pressed={sub.isTrue === true}
                        className={`rounded border px-2.5 py-1 text-xs font-medium transition-colors ${
                          sub.isTrue === true
                            ? 'border-[#16A34A] bg-green-50 text-[#16A34A]'
                            : 'border-[#E2E8F0] bg-white text-[#475569] hover:bg-slate-50'
                        }`}
                      >
                        Đúng
                      </button>
                      <button
                        type="button"
                        disabled={locked}
                        onClick={() => handleSubQuestionChange(sub.key, { isTrue: false })}
                        aria-pressed={sub.isTrue === false}
                        className={`rounded border px-2.5 py-1 text-xs font-medium transition-colors ${
                          sub.isTrue === false
                            ? 'border-[#DC2626] bg-red-50 text-[#DC2626]'
                            : 'border-[#E2E8F0] bg-white text-[#475569] hover:bg-slate-50'
                        }`}
                      >
                        Sai
                      </button>
                    </div>
                  </div>
                  {hasLatex(sub.text) && (
                    <div className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-xs text-[#0F172A]">
                      <MathText text={sub.text} />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </fieldset>
        )}

        {qType === 'short_answer' && (
          <div className="space-y-2.5 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3">
            <div>
              <label
                htmlFor={`q-short-correct-${index}`}
                className="mb-1 block text-xs font-medium text-[#475569]"
              >
                Đáp án chuẩn <span className="text-[#DC2626]">*</span>
              </label>
              <input
                id={`q-short-correct-${index}`}
                type="text"
                disabled={locked}
                value={question.correctText || ''}
                onChange={(e) => onChange(index, { ...question, correctText: e.target.value })}
                placeholder="VD: 2.5 hoặc -12 (hệ thống tự khớp dấu phẩy/chấm thập phân như 2,5 = 2.5)"
                className="h-9 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none disabled:bg-[#F8FAFC] disabled:text-[#475569]"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#475569]">
                  Các đáp án tương đương khác (không bắt buộc)
                </span>
                {!locked && (
                  <button
                    type="button"
                    onClick={() =>
                      onChange(index, {
                        ...question,
                        acceptedAnswers: [...acceptedAnswers, ''],
                      })
                    }
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#1E6BF1] hover:underline"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Thêm đáp án tương đương</span>
                  </button>
                )}
              </div>

              {acceptedAnswers.length > 0 && (
                <div className="space-y-1.5">
                  {acceptedAnswers.map((alias, aliasIdx) => (
                    <div key={aliasIdx} className="flex items-center gap-2">
                      <input
                        type="text"
                        disabled={locked}
                        value={alias}
                        onChange={(e) => {
                          const nextAliases = acceptedAnswers.map((item, idx) =>
                            idx === aliasIdx ? e.target.value : item
                          );
                          onChange(index, { ...question, acceptedAnswers: nextAliases });
                        }}
                        placeholder={`Đáp án chấp nhận #${aliasIdx + 1} (VD: 5/2)`}
                        aria-label={`Đáp án tương đương ${aliasIdx + 1} câu ${index + 1}`}
                        className="h-8 flex-1 rounded-md border border-[#E2E8F0] bg-white px-2.5 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none disabled:bg-[#F8FAFC]"
                      />
                      {!locked && (
                        <button
                          type="button"
                          onClick={() =>
                            onChange(index, {
                              ...question,
                              acceptedAnswers: acceptedAnswers.filter((_, idx) => idx !== aliasIdx),
                            })
                          }
                          aria-label="Xóa đáp án tương đương"
                          className="rounded border border-red-200 bg-white p-1.5 text-[#DC2626] hover:bg-red-50"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {qType === 'essay' && (
          <div className="space-y-2 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3">
            <label
              htmlFor={`q-sample-answer-${index}`}
              className="block text-xs font-medium text-[#475569]"
            >
              Hướng dẫn chấm / Đáp án tham khảo (tùy chọn)
            </label>
            <textarea
              id={`q-sample-answer-${index}`}
              rows={3}
              disabled={locked}
              value={question.sampleAnswer || ''}
              onChange={(e) => onChange(index, { ...question, sampleAnswer: e.target.value })}
              placeholder="Nhập biểu điểm, các bước giải hoặc đáp án gợi ý để giáo viên đối chiếu khi chấm..."
              className="w-full rounded-md border border-[#E2E8F0] bg-white p-2.5 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none disabled:bg-[#F8FAFC] disabled:text-[#475569]"
            />
            {hasLatex(question.sampleAnswer) && (
              <div className="rounded border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs text-[#0F172A]">
                <span className="mr-1.5 font-medium text-[#475569]">Xem trước:</span>
                <MathText text={question.sampleAnswer} />
              </div>
            )}
            <p className="text-[11px] text-[#64748B]">
              Câu tự luận cho phép học sinh nhập văn bản hoặc chụp ảnh bài viết tay, sau đó chờ giáo viên chấm điểm thủ công.
            </p>
          </div>
        )}

        {/* Explanation */}
        <div>
          <label
            htmlFor={`q-exp-${index}`}
            className="mb-1 block text-xs font-medium text-[#475569]"
          >
            Giải thích đáp án (không bắt buộc)
          </label>
          <input
            id={`q-exp-${index}`}
            type="text"
            disabled={locked}
            value={question.explanation || ''}
            onChange={(e) => onChange(index, { ...question, explanation: e.target.value })}
            placeholder="Hiển thị khi học sinh xem lại bài làm..."
            className="h-9 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none disabled:bg-[#F8FAFC] disabled:text-[#475569]"
          />
          {hasLatex(question.explanation) && (
            <div className="mt-1 rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-xs text-[#0F172A]">
              <span className="mr-1.5 font-medium text-[#475569]">Xem trước:</span>
              <MathText text={question.explanation} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
