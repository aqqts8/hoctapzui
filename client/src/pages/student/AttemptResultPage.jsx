import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Lock,
  MessageSquareText,
  XCircle,
} from 'lucide-react';
import { attemptApi } from '../../api/attemptApi';
import { getApiErrorMessage } from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import { formatDateTime, formatDurationSeconds, formatScore } from '../../utils/format';
import { Button } from '../../components/common/Button';
import { Card, CardBody, CardHeader } from '../../components/common/Card';
import { ErrorBanner } from '../../components/common/ErrorBanner';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { MathText } from '../../components/common/MathText';
import { PageHeader } from '../../components/common/PageHeader';
import { QuestionMediaBox } from '../../components/common/QuestionMediaBox';
import { StatusBadge } from '../../components/common/StatusBadge';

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

function renderQuestionStatusBadge(item, gradingStatus) {
  const qType = item.questionType || 'mcq';
  const maxPts = item.maxPoints ?? item.points ?? 1;

  if (qType === 'essay') {
    const isGraded = Boolean(
      item.isManuallyGraded ||
        item.gradedAt ||
        item.isGraded ||
        gradingStatus === 'graded'
    );

    if (!isGraded) {
      return (
        <span className="inline-flex shrink-0 items-center gap-1 rounded border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-medium text-[#D97706]">
          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Chờ giáo viên chấm</span>
        </span>
      );
    }
    const earned = Number(item.earnedPoints ?? 0);
    return (
      <span
        className={`inline-flex shrink-0 items-center gap-1 rounded border px-2 py-0.5 text-xs font-medium tabular-nums ${
          earned > 0
            ? 'border-green-200 bg-green-50 text-[#16A34A]'
            : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]'
        }`}
      >
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
        <span>
          {formatScore(earned)} / {formatScore(maxPts)} đ
        </span>
      </span>
    );
  }

  if (qType === 'true_false') {
    const subs = item.subQuestions || [];
    const matched = subs.filter((s) => getSubStudentAnswer(item, s) === Boolean(s.isTrue)).length;
    if (matched === subs.length && subs.length > 0) {
      return (
        <span className="inline-flex shrink-0 items-center gap-1 rounded border border-green-200 bg-green-50 px-2 py-0.5 text-xs font-medium text-[#16A34A]">
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Đúng {matched}/{subs.length} ý</span>
        </span>
      );
    }
    if (matched > 0) {
      return (
        <span className="inline-flex shrink-0 items-center gap-1 rounded border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-medium text-[#D97706]">
          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Đúng {matched}/{subs.length} ý</span>
        </span>
      );
    }
    return (
      <span className="inline-flex shrink-0 items-center gap-1 rounded border border-red-200 bg-red-50 px-2 py-0.5 text-xs font-medium text-[#DC2626]">
        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Sai 0/{subs.length || 4} ý</span>
      </span>
    );
  }

  if (item.isCorrect) {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 rounded border border-green-200 bg-green-50 px-2 py-0.5 text-xs font-medium text-[#16A34A]">
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Đúng</span>
      </span>
    );
  }

  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded border border-red-200 bg-red-50 px-2 py-0.5 text-xs font-medium text-[#DC2626]">
      <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
      <span>Sai</span>
    </span>
  );
}

export function AttemptResultPage() {
  const { attemptId } = useParams();
  const { isAuthenticated } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadResult = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await attemptApi.getResult(attemptId);
      setData(res);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Không thể tải kết quả bài làm.'));
    } finally {
      setLoading(false);
    }
  }, [attemptId]);

  useEffect(() => {
    loadResult();
  }, [loadResult]);

  if (loading) return <LoadingSkeleton rows={4} />;
  if (error && !data) {
    return (
      <div className="space-y-4">
        <ErrorBanner message={error} onRetry={loadResult} />
        <Link to={isAuthenticated ? '/student/exams' : '/public-exams'}>
          <Button variant="secondary">
            {isAuthenticated ? 'Quay lại bài kiểm tra' : 'Về Kho đề thi công khai'}
          </Button>
        </Link>
      </div>
    );
  }

  const attempt = data?.attempt;
  const details = data?.details;
  const canReview = Array.isArray(details);
  const gradingStatus = attempt?.gradingStatus || 'auto_graded';
  const backExamsPath = isAuthenticated ? '/student/exams' : '/public-exams';

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumb={
          <span>
            <Link to={backExamsPath} className="text-[#1E6BF1] hover:underline">
              {isAuthenticated ? 'Bài kiểm tra' : 'Kho đề công khai'}
            </Link>{' '}
            / Kết quả
          </span>
        }
        title={attempt?.title ? `Kết quả: ${attempt.title}` : 'Kết quả bài kiểm tra'}
        subtitle={
          attempt?.submittedAt
            ? `Nộp bài lúc ${formatDateTime(attempt.submittedAt)}${
                attempt?.isGuest && attempt?.guestInfo?.fullName
                  ? ` • Thí sinh: ${attempt.guestInfo.fullName} • ${attempt.guestInfo.className} • ${attempt.guestInfo.school}`
                  : ''
              }`
            : undefined
        }
        actions={
          isAuthenticated ? (
            <>
              <Link to="/student/classes">
                <Button variant="secondary">Lớp học của tôi</Button>
              </Link>
              <Link to="/student/exams">
                <Button>Danh sách bài kiểm tra</Button>
              </Link>
            </>
          ) : (
            <>
              {attempt?.examId && (
                <Link to={`/exams/${attempt.examId}/take`}>
                  <Button variant="secondary">Làm lại đề này</Button>
                </Link>
              )}
              <Link to="/public-exams">
                <Button>Kho đề công khai</Button>
              </Link>
            </>
          )
        }
      />

      {attempt?.autoSubmitReason && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" aria-hidden="true" />
          <div>
            <p className="font-semibold">Bài thi được hệ thống tự động nộp</p>
            <p className="mt-0.5 text-xs">
              Lý do:{' '}
              {attempt.autoSubmitReason === 'tab_switch_limit'
                ? 'Vượt quá số lần rời khỏi màn hình làm bài cho phép.'
                : 'Hết thời gian làm bài.'}
            </p>
          </div>
        </div>
      )}

      {gradingStatus === 'pending_manual' && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"
        >
          <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" aria-hidden="true" />
          <div>
            <p className="font-semibold">Bài thi đang chờ giáo viên chấm phần tự luận</p>
            <p className="mt-0.5 text-xs text-amber-900">
              Điểm hiển thị bên dưới hiện là điểm tạm tính cho phần chấm tự động. Điểm chính thức sẽ
              được cập nhật ngay khi giáo viên hoàn tất chấm điểm và nhận xét câu tự luận.
            </p>
          </div>
        </div>
      )}

      {/* Score Summary */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card>
          <CardBody>
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-[#475569]">
                {gradingStatus === 'pending_manual'
                  ? 'Điểm tạm tính (/10)'
                  : 'Điểm số (thang 10)'}
              </p>
              {gradingStatus === 'graded' && (
                <span className="rounded border border-green-200 bg-green-50 px-1.5 py-0.5 text-[10px] font-medium text-[#16A34A]">
                  Đã chấm đủ
                </span>
              )}
              {gradingStatus === 'pending_manual' && (
                <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-[#D97706]">
                  Chờ chấm
                </span>
              )}
            </div>
            <p className="mt-1 text-3xl font-bold text-[#1E6BF1] tabular-nums">
              {formatScore(attempt?.score)}
            </p>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <p className="text-xs font-medium text-[#475569]">Số câu đúng (tự động)</p>
            <p className="mt-1 text-2xl font-semibold text-[#16A34A] tabular-nums">
              {attempt?.correctCount ?? 0} / {attempt?.totalQuestions ?? 0}
            </p>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <p className="text-xs font-medium text-[#475569]">Thời gian làm bài</p>
            <p className="mt-1 text-base font-semibold text-[#0F172A]">
              {formatDurationSeconds(attempt?.durationSeconds)}
            </p>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <p className="text-xs font-medium text-[#475569]">Rời khỏi màn hình</p>
            <div className="mt-1 flex items-center gap-2">
              <span className="text-xl font-semibold text-[#0F172A] tabular-nums">
                {attempt?.tabSwitchCount || 0} lần
              </span>
              {attempt?.tabSwitchCount > 0 && <StatusBadge status="warning" label="Cảnh báo" />}
            </div>
          </CardBody>
        </Card>
      </div>

      {/* Detailed Breakdown or Locked Notice */}
      {canReview ? (
        <Card>
          <CardHeader>
            <h2 className="text-base font-semibold text-[#0F172A]">Chi tiết đáp án từng câu</h2>
          </CardHeader>
          <CardBody className="space-y-4">
            {details.map((item, idx) => {
              const qType = item.questionType || 'mcq';
              const maxPts = item.maxPoints ?? item.points ?? 1;
              const essayStudent =
                qType === 'essay' && item.studentAnswer && typeof item.studentAnswer === 'object'
                  ? item.studentAnswer
                  : {
                      text: typeof item.studentAnswer === 'string' ? item.studentAnswer : '',
                      imageUrl: '',
                    };
              const isEssayGraded =
                qType === 'essay' &&
                Boolean(
                  item.isManuallyGraded ||
                    item.gradedAt ||
                    item.isGraded ||
                    gradingStatus === 'graded'
                );

              return (
                <div key={item._id || idx} className="rounded-lg border border-[#E2E8F0] p-4 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1 flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded border border-[#C7DBFF] bg-[#EEF4FF] px-2 py-0.5 text-[11px] font-medium text-[#1E6BF1]">
                          {QUESTION_TYPE_LABELS[qType] || QUESTION_TYPE_LABELS.mcq}
                        </span>
                        <span className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[11px] font-medium text-[#475569] tabular-nums">
                          {typeof item.earnedPoints === 'number' &&
                          (qType !== 'essay' || isEssayGraded)
                            ? `${formatScore(item.earnedPoints)} / ${formatScore(maxPts)} điểm`
                            : `${formatScore(maxPts)} điểm`}
                        </span>
                      </div>
                      <p className="font-medium text-[#0F172A] whitespace-pre-wrap">
                        Câu {item.orderIndex || idx + 1}: <MathText text={item.content} />
                      </p>
                    </div>
                    {renderQuestionStatusBadge(item, gradingStatus)}
                  </div>

                  {item.media?.url && <QuestionMediaBox media={item.media} compact />}

                  {/* 1. MCQ */}
                  {qType === 'mcq' && (
                    <>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {(item.options || []).map((opt) => {
                          const isStudentChoice = item.studentAnswer === opt.key;
                          const isCorrectOpt = item.correctAnswer === opt.key;

                          let boxClass = 'border-[#E2E8F0] bg-white text-[#475569]';
                          if (isCorrectOpt) {
                            boxClass = 'border-[#16A34A] bg-green-50 text-[#16A34A] font-medium';
                          } else if (isStudentChoice && !isCorrectOpt) {
                            boxClass = 'border-[#DC2626] bg-red-50 text-[#DC2626] font-medium';
                          }

                          return (
                            <div
                              key={opt.key}
                              className={`rounded border px-3 py-2 text-xs ${boxClass}`}
                            >
                              <strong>{opt.label || opt.key}.</strong> <MathText text={opt.text} />
                              {isStudentChoice && ' • Bạn đã chọn'}
                              {isCorrectOpt && ' • Đáp án đúng'}
                            </div>
                          );
                        })}
                      </div>
                      {!item.studentAnswer && (
                        <p className="text-xs text-[#64748B]">
                          Bạn chưa chọn đáp án cho câu này.
                        </p>
                      )}
                    </>
                  )}

                  {/* 2. True/False */}
                  {qType === 'true_false' && (
                    <div className="space-y-2">
                      {(item.subQuestions || []).map((sub) => {
                        const studentVal = getSubStudentAnswer(item, sub);
                        const correctVal = Boolean(sub.isTrue);
                        const matched = studentVal !== null && studentVal === correctVal;
                        return (
                          <div
                            key={sub.key}
                            className={`flex flex-col gap-2 rounded-md border px-3 py-2 text-xs sm:flex-row sm:items-center sm:justify-between ${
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
                              <span
                                className={`rounded border px-2 py-0.5 font-medium ${
                                  studentVal === null
                                    ? 'border-[#E2E8F0] bg-white text-[#64748B]'
                                    : matched
                                      ? 'border-green-300 bg-white text-[#16A34A]'
                                      : 'border-red-300 bg-white text-[#DC2626]'
                                }`}
                              >
                                Bạn chọn:{' '}
                                {studentVal === null ? 'Bỏ trống' : studentVal ? 'Đúng' : 'Sai'}
                              </span>
                              <span className="rounded border border-green-200 bg-green-50 px-2 py-0.5 font-medium text-[#16A34A]">
                                Đáp án: {correctVal ? 'Đúng' : 'Sai'}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* 3. Short Answer */}
                  {qType === 'short_answer' && (
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 text-xs">
                      <div
                        className={`rounded-md border p-3 ${
                          !item.studentAnswer
                            ? 'border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]'
                            : item.isCorrect
                              ? 'border-green-200 bg-green-50 text-[#16A34A]'
                              : 'border-red-200 bg-red-50 text-[#DC2626]'
                        }`}
                      >
                        <p className="font-semibold">Câu trả lời của bạn:</p>
                        <p className="mt-1 text-sm font-medium">
                          {item.studentAnswer ? String(item.studentAnswer) : 'Chưa trả lời'}
                        </p>
                      </div>
                      <div className="rounded-md border border-green-200 bg-green-50/60 p-3 text-[#16A34A]">
                        <p className="font-semibold">Đáp án chuẩn:</p>
                        <p className="mt-1 text-sm font-medium">{item.correctText || '—'}</p>
                        {Array.isArray(item.acceptedAnswers) && item.acceptedAnswers.length > 0 && (
                          <p className="mt-1 text-[11px] text-[#15803D]">
                            Chấp nhận thêm: {item.acceptedAnswers.join(' ; ')}
                          </p>
                        )}
                      </div>
                    </div>
                  )}

                  {/* 4. Essay */}
                  {qType === 'essay' && (
                    <div className="space-y-2.5 text-xs">
                      <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-2">
                        <p className="font-semibold text-[#0F172A]">Bài làm của bạn:</p>
                        {essayStudent.text ? (
                          <p className="whitespace-pre-wrap text-sm text-[#0F172A] leading-relaxed">
                            {essayStudent.text}
                          </p>
                        ) : !essayStudent.imageUrl ? (
                          <p className="text-[#64748B] italic">Bạn chưa nộp nội dung cho câu tự luận này.</p>
                        ) : null}
                        {essayStudent.imageUrl && (
                          <QuestionMediaBox
                            media={{
                              type: 'image',
                              url: essayStudent.imageUrl,
                              fileName: 'Ảnh bài làm của bạn',
                            }}
                            compact
                          />
                        )}
                      </div>

                      {isEssayGraded ? (
                        <div className="rounded-md border border-[#C7DBFF] bg-[#EEF4FF]/60 p-3 space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 font-semibold text-[#1E40AF]">
                              <MessageSquareText className="h-3.5 w-3.5" aria-hidden="true" />
                              Kết quả chấm từ giáo viên
                            </span>
                            <span className="font-semibold text-[#1E6BF1] tabular-nums">
                              {formatScore(item.earnedPoints ?? 0)} / {formatScore(maxPts)} điểm
                            </span>
                          </div>
                          {item.manualFeedback ? (
                            <p className="whitespace-pre-wrap text-xs text-[#0F172A]">
                              <strong>Nhận xét:</strong> {item.manualFeedback}
                            </p>
                          ) : (
                            <p className="text-xs text-[#475569] italic">
                              Giáo viên không để lại nhận xét bổ sung.
                            </p>
                          )}
                        </div>
                      ) : (
                        <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-[#D97706]">
                          Câu tự luận đang chờ giáo viên chấm điểm và nhận xét.
                        </div>
                      )}

                      {item.sampleAnswer && (
                        <div className="rounded-md border border-[#E2E8F0] bg-white p-3">
                          <p className="font-semibold text-[#0F172A]">
                            Đáp án tham khảo / Gợi ý chấm:
                          </p>
                          <p className="mt-1 whitespace-pre-wrap text-xs text-[#475569]">
                            <MathText text={item.sampleAnswer} />
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {item.explanation && (
                    <p className="rounded bg-[#F8FAFC] px-3 py-2 text-xs text-[#475569]">
                      <strong className="text-[#0F172A]">Lời giải:</strong>{' '}
                      <MathText text={item.explanation} />
                    </p>
                  )}
                </div>
              );
            })}
          </CardBody>
        </Card>
      ) : (
        <Card>
          <CardBody className="flex items-center gap-3 text-sm text-[#475569]">
            <Lock className="h-5 w-5 shrink-0 text-[#64748B]" aria-hidden="true" />
            <span>Giáo viên không bật chế độ xem lại đáp án cho bài kiểm tra này.</span>
          </CardBody>
        </Card>
      )}
    </div>
  );
}
