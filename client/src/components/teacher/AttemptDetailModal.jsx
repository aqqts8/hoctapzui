import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Save,
  XCircle,
} from 'lucide-react';
import { attemptApi } from '../../api/attemptApi';
import { getApiErrorMessage } from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import { formatDateTime, formatDurationSeconds, formatScore } from '../../utils/format';
import { Button } from '../common/Button';
import { ErrorBanner } from '../common/ErrorBanner';
import { LoadingSkeleton } from '../common/LoadingSkeleton';
import { MathText } from '../common/MathText';
import { Modal } from '../common/Modal';
import { QuestionMediaBox } from '../common/QuestionMediaBox';
import { StatusBadge } from '../common/StatusBadge';

const QUESTION_TYPE_LABELS = {
  mcq: 'Trắc nghiệm 4 chọn',
  true_false: 'Đúng/Sai 4 ý',
  short_answer: 'Trả lời ngắn',
  essay: 'Tự luận',
};

function getSubStudentAnswer(item, sub) {
  if (typeof sub?.studentChoice === 'boolean') return sub.studentChoice;
  if (typeof sub?.studentAnswer === 'boolean') return sub.studentAnswer;
  if (item?.studentSubAnswers && typeof item.studentSubAnswers[sub.key] === 'boolean') {
    return item.studentSubAnswers[sub.key];
  }
  if (
    item?.studentAnswer &&
    typeof item.studentAnswer === 'object' &&
    typeof item.studentAnswer[sub.key] === 'boolean'
  ) {
    return item.studentAnswer[sub.key];
  }
  return null;
}

function initEssayGradesFromDetails(details = [], gradingStatus = 'auto_graded') {
  const initial = {};
  for (const item of details) {
    if ((item.questionType || 'mcq') === 'essay') {
      const qId = String(item._id);
      const isGraded = Boolean(
        item.isManuallyGraded ||
          item.gradedAt ||
          item.isGraded ||
          gradingStatus === 'graded'
      );
      initial[qId] = {
        earnedPoints:
          isGraded && item.earnedPoints !== undefined && item.earnedPoints !== null
            ? String(item.earnedPoints)
            : '',
        feedback: item.manualFeedback ?? item.feedback ?? '',
      };
    }
  }
  return initial;
}

export function AttemptDetailModal({ isOpen, onClose, studentRow, onGraded }) {
  const toast = useToast();
  const attempts = studentRow?.attempts || [];
  const [selectedId, setSelectedId] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [resultData, setResultData] = useState(null);
  const [essayGrades, setEssayGrades] = useState({});
  const [savingGrades, setSavingGrades] = useState(false);
  const [gradeError, setGradeError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const defaultAttempt =
      studentRow?.bestAttempt?._id || attempts[0]?._id || '';
    setSelectedId(defaultAttempt);
    setResultData(null);
    setEssayGrades({});
    setError('');
    setGradeError('');
  }, [isOpen, studentRow]);

  useEffect(() => {
    if (!isOpen || !selectedId) return;
    let active = true;
    async function load() {
      setLoading(true);
      setError('');
      setGradeError('');
      try {
        const data = await attemptApi.getResult(selectedId);
        if (active) {
          setResultData(data);
          setEssayGrades(
            initEssayGradesFromDetails(
              data?.details || [],
              data?.attempt?.gradingStatus || 'auto_graded'
            )
          );
        }
      } catch (err) {
        if (active) setError(getApiErrorMessage(err, 'Không thể tải chi tiết bài làm.'));
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [isOpen, selectedId]);

  const attempt = resultData?.attempt;
  const details = resultData?.details || [];
  const essayItems = details.filter((item) => (item.questionType || 'mcq') === 'essay');
  const hasEssays = essayItems.length > 0 && attempt?.status && attempt.status !== 'in_progress';
  const gradingStatus = attempt?.gradingStatus || 'auto_graded';

  const handleEssayInputChange = (qId, field, value) => {
    setEssayGrades((prev) => ({
      ...prev,
      [qId]: {
        earnedPoints: prev[qId]?.earnedPoints ?? '',
        feedback: prev[qId]?.feedback ?? '',
        [field]: value,
      },
    }));
  };

  const handleSaveManualGrades = async () => {
    if (!attempt?._id || !hasEssays) return;
    setGradeError('');

    const payloadGrades = {};
    for (let i = 0; i < essayItems.length; i += 1) {
      const item = essayItems[i];
      const qId = String(item._id);
      const maxPts = Number(item.maxPoints ?? item.points ?? 1);
      const entry = essayGrades[qId] || {};
      const rawScore = String(entry.earnedPoints ?? '').trim();

      if (rawScore === '') {
        setGradeError(`Vui lòng nhập điểm cho câu tự luận (Câu ${item.orderIndex || i + 1}).`);
        return;
      }
      const numericScore = Number(rawScore);
      if (!Number.isFinite(numericScore) || numericScore < 0 || numericScore > maxPts) {
        setGradeError(
          `Điểm câu ${item.orderIndex || i + 1} phải nằm trong khoảng từ 0 đến ${maxPts}.`
        );
        return;
      }

      payloadGrades[qId] = {
        earnedPoints: numericScore,
        feedback: String(entry.feedback || '').trim(),
      };
    }

    setSavingGrades(true);
    try {
      await attemptApi.manualGrade(attempt._id, payloadGrades);
      const refreshed = await attemptApi.getResult(attempt._id);
      setResultData(refreshed);
      setEssayGrades(
        initEssayGradesFromDetails(
          refreshed?.details || [],
          refreshed?.attempt?.gradingStatus || 'auto_graded'
        )
      );
      toast.success('Đã lưu điểm chấm tự luận và cập nhật bảng điểm.');
      if (onGraded) {
        await onGraded(refreshed);
      }
    } catch (err) {
      const msg = getApiErrorMessage(err, 'Không thể lưu điểm chấm tự luận.');
      setGradeError(msg);
      toast.error(msg);
    } finally {
      setSavingGrades(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="xl"
      title={`Chi tiết bài làm: ${studentRow?.fullName || studentRow?.student?.fullName || 'Học sinh'}`}
    >
      {attempts.length === 0 ? (
        <p className="text-sm text-[#475569]">Học sinh chưa có lượt làm bài nào.</p>
      ) : (
        <div className="space-y-4">
          {attempts.length > 1 && (
            <div className="flex flex-wrap gap-2">
              {attempts.map((att, idx) => {
                const active = att._id === selectedId;
                return (
                  <button
                    key={att._id}
                    type="button"
                    onClick={() => setSelectedId(att._id)}
                    className={`whitespace-nowrap rounded-md border px-3 py-1.5 text-xs font-medium ${
                      active
                        ? 'border-[#1E6BF1] bg-[#EEF4FF] text-[#1E6BF1]'
                        : 'border-[#E2E8F0] bg-white text-[#475569] hover:bg-slate-50'
                    }`}
                  >
                    Lượt {att.attemptNumber || idx + 1} ({formatScore(att.score)} điểm)
                    {att.gradingStatus === 'pending_manual' ? ' • Chờ chấm' : ''}
                  </button>
                );
              })}
            </div>
          )}

          <ErrorBanner message={error} />
          {loading && <LoadingSkeleton rows={3} />}

          {!loading && attempt && (
            <>
              <div className="grid grid-cols-2 gap-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4 sm:grid-cols-4">
                <div>
                  <p className="text-xs text-[#475569]">Điểm số</p>
                  <p className="mt-0.5 text-lg font-semibold text-[#0F172A] tabular-nums">
                    {attempt.status === 'in_progress'
                      ? 'Đang làm'
                      : `${formatScore(attempt.score)} / 10`}
                  </p>
                  {attempt.status !== 'in_progress' && gradingStatus === 'pending_manual' && (
                    <span className="mt-1 inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-[#D97706]">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      Chờ chấm tự luận
                    </span>
                  )}
                  {attempt.status !== 'in_progress' && gradingStatus === 'graded' && (
                    <span className="mt-1 inline-flex items-center gap-1 rounded border border-green-200 bg-green-50 px-1.5 py-0.5 text-[10px] font-medium text-[#16A34A]">
                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      Đã chấm đủ
                    </span>
                  )}
                </div>
                <div>
                  <p className="text-xs text-[#475569]">Số câu đúng (tự động)</p>
                  <p className="mt-0.5 text-lg font-semibold text-[#0F172A] tabular-nums">
                    {attempt.correctCount ?? 0} / {attempt.totalQuestions ?? details.length}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#475569]">Thời gian làm</p>
                  <p className="mt-0.5 text-sm font-medium text-[#0F172A]">
                    {formatDurationSeconds(attempt.durationSeconds)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#475569]">Rời màn hình</p>
                  <div className="mt-1 flex items-center gap-1.5">
                    <span className="text-sm font-semibold text-[#0F172A] tabular-nums">
                      {attempt.tabSwitchCount || 0} lần
                    </span>
                    {attempt.tabSwitchCount > 0 && <StatusBadge status="warning" label="Cảnh báo" />}
                  </div>
                </div>
              </div>

              {attempt.autoSubmitReason && (
                <div className="flex items-center gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-[#D97706]">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>
                    Hệ thống tự động nộp bài:{' '}
                    {attempt.autoSubmitReason === 'tab_switch_limit'
                      ? 'Vượt quá giới hạn rời khỏi màn hình làm bài'
                      : 'Hết thời gian làm bài'}
                  </span>
                </div>
              )}

              {attempt.tabSwitchLogs?.length > 0 && (
                <div className="rounded-lg border border-[#E2E8F0] p-3">
                  <h3 className="mb-1.5 text-xs font-semibold text-[#0F172A]">
                    Nhật ký rời khỏi màn hình
                  </h3>
                  <ul className="space-y-1 text-xs text-[#475569]">
                    {attempt.tabSwitchLogs.map((log, i) => (
                      <li key={i}>
                        • {formatDateTime(log.timestamp)} — {log.reason || 'Rời khỏi màn hình'}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[#0F172A]">Chi tiết từng câu hỏi</h3>
                  {hasEssays && (
                    <span className="text-xs text-[#475569]">
                      Có <strong>{essayItems.length}</strong> câu tự luận — nhập điểm &amp; nhận xét bên dưới
                    </span>
                  )}
                </div>

                {details.map((item, idx) => {
                  const qId = String(item._id);
                  const qType = item.questionType || 'mcq';
                  const maxPts = item.maxPoints ?? item.points ?? 1;
                  const essayStudent =
                    qType === 'essay' && item.studentAnswer && typeof item.studentAnswer === 'object'
                      ? item.studentAnswer
                      : {
                          text: typeof item.studentAnswer === 'string' ? item.studentAnswer : '',
                          imageUrl: '',
                        };
                  const gradeState = essayGrades[qId] || { earnedPoints: '', feedback: '' };

                  return (
                    <div
                      key={item._id || idx}
                      className="rounded-lg border border-[#E2E8F0] p-4 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-1 flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded border border-[#C7DBFF] bg-[#EEF4FF] px-2 py-0.5 text-[11px] font-medium text-[#1E6BF1]">
                              {QUESTION_TYPE_LABELS[qType] || QUESTION_TYPE_LABELS.mcq}
                            </span>
                            <span className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[11px] font-medium text-[#475569] tabular-nums">
                              {formatScore(maxPts)} điểm
                            </span>
                          </div>
                          <p className="font-medium text-[#0F172A] whitespace-pre-wrap">
                            Câu {item.orderIndex || idx + 1}: <MathText text={item.content} />
                          </p>
                        </div>

                        {qType === 'essay' ? (
                          !(
                            item.isManuallyGraded ||
                            item.gradedAt ||
                            item.isGraded ||
                            gradingStatus === 'graded'
                          ) ? (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-medium text-[#D97706]">
                              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                              Chờ chấm
                            </span>
                          ) : (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded border border-[#C7DBFF] bg-[#EEF4FF] px-2 py-0.5 text-xs font-medium text-[#1E6BF1] tabular-nums">
                              {formatScore(item.earnedPoints ?? 0)} / {formatScore(maxPts)} đ
                            </span>
                          )
                        ) : qType === 'true_false' ? (
                          (() => {
                            const subs = item.subQuestions || [];
                            const matched = subs.filter(
                              (s) => getSubStudentAnswer(item, s) === Boolean(s.isTrue)
                            ).length;
                            return (
                              <span
                                className={`inline-flex shrink-0 items-center gap-1 rounded border px-2 py-0.5 text-xs font-medium ${
                                  matched === subs.length && subs.length > 0
                                    ? 'border-green-200 bg-green-50 text-[#16A34A]'
                                    : matched > 0
                                      ? 'border-amber-200 bg-amber-50 text-[#D97706]'
                                      : 'border-red-200 bg-red-50 text-[#DC2626]'
                                }`}
                              >
                                Đúng {matched}/{subs.length || 4} ý
                              </span>
                            );
                          })()
                        ) : item.isCorrect ? (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded border border-green-200 bg-green-50 px-2 py-0.5 text-xs font-medium text-[#16A34A]">
                            <CheckCircle2 className="h-3.5 w-3.5" /> Đúng
                          </span>
                        ) : (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded border border-red-200 bg-red-50 px-2 py-0.5 text-xs font-medium text-[#DC2626]">
                            <XCircle className="h-3.5 w-3.5" /> Sai
                          </span>
                        )}
                      </div>

                      {item.media?.url && <QuestionMediaBox media={item.media} compact />}

                      {/* MCQ */}
                      {qType === 'mcq' && (
                        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                          {(item.options || []).map((opt) => {
                            const isStudentChoice = item.studentAnswer === opt.key;
                            const isCorrectOpt = item.correctAnswer === opt.key;
                            let boxClass = 'border-[#E2E8F0] bg-white text-[#475569]';
                            if (isCorrectOpt) {
                              boxClass =
                                'border-[#16A34A] bg-green-50 text-[#16A34A] font-medium';
                            } else if (isStudentChoice && !isCorrectOpt) {
                              boxClass =
                                'border-[#DC2626] bg-red-50 text-[#DC2626] font-medium';
                            }
                            return (
                              <div
                                key={opt.key}
                                className={`rounded border px-3 py-1.5 text-xs ${boxClass}`}
                              >
                                <strong>{opt.label || opt.key}.</strong>{' '}
                                <MathText text={opt.text} />
                                {isStudentChoice && ' (Học sinh chọn)'}
                                {isCorrectOpt && ' (Đáp án đúng)'}
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* True/False */}
                      {qType === 'true_false' && (
                        <div className="space-y-1.5">
                          {(item.subQuestions || []).map((sub) => {
                            const studentVal = getSubStudentAnswer(item, sub);
                            const correctVal = Boolean(sub.isTrue);
                            const matched = studentVal !== null && studentVal === correctVal;
                            return (
                              <div
                                key={sub.key}
                                className={`flex flex-col gap-1.5 rounded border px-3 py-1.5 text-xs sm:flex-row sm:items-center sm:justify-between ${
                                  studentVal === null
                                    ? 'border-[#E2E8F0] bg-[#F8FAFC]'
                                    : matched
                                      ? 'border-green-200 bg-green-50/60'
                                      : 'border-red-200 bg-red-50/60'
                                }`}
                              >
                                <div className="flex-1 text-[#0F172A]">
                                  <strong className="mr-1.5 text-[#1E6BF1]">{sub.key})</strong>
                                  <MathText text={sub.text} />
                                </div>
                                <div className="flex flex-wrap items-center gap-2 shrink-0">
                                  <span className="text-[#475569]">
                                    HS:{' '}
                                    <strong>
                                      {studentVal === null
                                        ? 'Bỏ trống'
                                        : studentVal
                                          ? 'Đúng'
                                          : 'Sai'}
                                    </strong>
                                  </span>
                                  <span className="font-medium text-[#16A34A]">
                                    Đáp án: {correctVal ? 'Đúng' : 'Sai'}
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* Short Answer */}
                      {qType === 'short_answer' && (
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs">
                          <div
                            className={`rounded border px-3 py-2 ${
                              !item.studentAnswer
                                ? 'border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]'
                                : item.isCorrect
                                  ? 'border-green-200 bg-green-50 text-[#16A34A]'
                                  : 'border-red-200 bg-red-50 text-[#DC2626]'
                            }`}
                          >
                            <span className="font-semibold">Học sinh trả lời:</span>{' '}
                            <span className="font-medium">
                              {item.studentAnswer ? String(item.studentAnswer) : 'Chưa trả lời'}
                            </span>
                          </div>
                          <div className="rounded border border-green-200 bg-green-50/60 px-3 py-2 text-[#16A34A]">
                            <span className="font-semibold">Đáp án chuẩn:</span>{' '}
                            <span className="font-medium">{item.correctText || '—'}</span>
                          </div>
                        </div>
                      )}

                      {/* Essay & Manual Grading Form */}
                      {qType === 'essay' && (
                        <div className="space-y-2.5 text-xs">
                          <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-2">
                            <p className="font-semibold text-[#0F172A]">Bài làm của học sinh:</p>
                            {essayStudent.text ? (
                              <p className="whitespace-pre-wrap text-sm text-[#0F172A] leading-relaxed">
                                {essayStudent.text}
                              </p>
                            ) : !essayStudent.imageUrl ? (
                              <p className="italic text-[#64748B]">
                                Học sinh chưa nhập nội dung cho câu tự luận này.
                              </p>
                            ) : null}
                            {essayStudent.imageUrl && (
                              <QuestionMediaBox
                                media={{
                                  type: 'image',
                                  url: essayStudent.imageUrl,
                                  fileName: 'Ảnh bài làm của học sinh',
                                }}
                                compact
                              />
                            )}
                          </div>

                          {item.sampleAnswer && (
                            <div className="rounded-md border border-[#E2E8F0] bg-white p-2.5">
                              <span className="font-semibold text-[#0F172A]">
                                Gợi ý chấm / Đáp án tham khảo:
                              </span>{' '}
                              <MathText text={item.sampleAnswer} />
                            </div>
                          )}

                          {attempt.status !== 'in_progress' && (
                            <div className="rounded-md border border-[#C7DBFF] bg-[#EEF4FF]/50 p-3 space-y-2.5">
                              <p className="font-semibold text-[#1E40AF]">
                                Chấm điểm tự luận (Câu {item.orderIndex || idx + 1})
                              </p>
                              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                                <div className="sm:col-span-4">
                                  <label
                                    htmlFor={`grade-pts-${qId}`}
                                    className="mb-1 block text-xs font-medium text-[#0F172A]"
                                  >
                                    Điểm đạt được (tối đa {formatScore(maxPts)})
                                  </label>
                                  <input
                                    id={`grade-pts-${qId}`}
                                    type="number"
                                    min={0}
                                    max={maxPts}
                                    step="any"
                                    value={gradeState.earnedPoints}
                                    onChange={(e) =>
                                      handleEssayInputChange(qId, 'earnedPoints', e.target.value)
                                    }
                                    placeholder={`0 - ${formatScore(maxPts)}`}
                                    className="h-9 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] tabular-nums focus:border-[#1E6BF1] focus:outline-none"
                                  />
                                </div>
                                <div className="sm:col-span-8">
                                  <label
                                    htmlFor={`grade-fb-${qId}`}
                                    className="mb-1 block text-xs font-medium text-[#0F172A]"
                                  >
                                    Nhận xét của giáo viên
                                  </label>
                                  <input
                                    id={`grade-fb-${qId}`}
                                    type="text"
                                    value={gradeState.feedback}
                                    onChange={(e) =>
                                      handleEssayInputChange(qId, 'feedback', e.target.value)
                                    }
                                    placeholder="Nhận xét bài làm, lỗi sai hoặc lời khen..."
                                    className="h-9 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
                                  />
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {item.explanation && (
                        <p className="mt-2 text-xs text-[#475569]">
                          <span className="font-medium text-[#0F172A]">Lời giải:</span>{' '}
                          <MathText text={item.explanation} />
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>

              {hasEssays && (
                <div className="sticky bottom-0 z-10 space-y-2 rounded-lg border border-[#C7DBFF] bg-white p-3 shadow-sm">
                  {gradeError && (
                    <p className="text-xs font-medium text-[#DC2626]">{gradeError}</p>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs text-[#475569]">
                      Sau khi lưu, điểm tổng trên thang 10 của học sinh sẽ được tự động cập nhật.
                    </span>
                    <Button
                      type="button"
                      onClick={handleSaveManualGrades}
                      loading={savingGrades}
                    >
                      <Save className="h-4 w-4" aria-hidden="true" />
                      <span>Lưu điểm tự luận</span>
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </Modal>
  );
}
