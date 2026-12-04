import { Link } from 'react-router-dom';
import { Clock, FileQuestion, Globe, Play, RotateCcw, Eye } from 'lucide-react';
import { formatDateTime, formatScore } from '../../utils/format';
import { Button } from './Button';
import { Card, CardBody, CardFooter } from './Card';
import { StatusBadge } from './StatusBadge';

export function StudentExamCard({ exam, takePath }) {
  const attempts = exam.attempts || [];
  const finishedAttempts = attempts.filter((a) => a.status !== 'in_progress');
  const latestFinished = finishedAttempts[finishedAttempts.length - 1] || finishedAttempts[0];
  const resultAttemptId = latestFinished?._id || exam.latestAttemptId || exam.bestAttemptId;
  const hasInProgress = exam.status === 'Đang làm dở' || Boolean(exam.inProgressAttemptId);

  const maxAttempts = exam.maxAttempts ?? 1;
  const attemptsUsed = exam.attemptsUsed ?? finishedAttempts.length;
  const questionsCount = exam.questionsCount ?? exam.totalQuestions ?? 0;
  const classNames = exam.classNames?.length
    ? exam.classNames
    : (exam.classes || []).map((c) => c.name).filter(Boolean);
  const resolvedTakePath = takePath || `/student/exams/${exam._id}/take`;
  const metaLine =
    classNames.length > 0
      ? classNames.join(', ')
      : [exam.subject, exam.grade, exam.teacher?.fullName].filter(Boolean).join(' • ');

  return (
    <Card className="flex flex-col justify-between">
      <CardBody className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <h3 className="text-base font-semibold text-[#0F172A] leading-snug">{exam.title}</h3>
              {exam.isPublic && (
                <span className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700">
                  <Globe className="h-3 w-3" aria-hidden="true" />
                  <span>Công khai</span>
                </span>
              )}
            </div>
            {metaLine && <p className="mt-0.5 text-xs text-[#475569]">{metaLine}</p>}
          </div>
          <StatusBadge
            status={exam.notOpenedYet ? 'Chưa mở' : exam.status}
          />
        </div>

        {exam.description && (
          <p className="line-clamp-2 text-xs text-[#475569]">{exam.description}</p>
        )}

        <div className="grid grid-cols-2 gap-2 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs text-[#475569]">
          <div className="flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              Thời gian: <strong className="text-[#0F172A]">{exam.durationMinutes} phút</strong>
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <FileQuestion className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              Số câu: <strong className="text-[#0F172A]">{questionsCount} câu</strong>
            </span>
          </div>
          <div>
            Số lượt:{' '}
            <strong className="text-[#0F172A] tabular-nums">
              {attemptsUsed}/{maxAttempts} lượt
            </strong>
          </div>
          <div>
            Điểm cao nhất:{' '}
            <strong className="text-[#0F172A] tabular-nums">
              {exam.bestScore !== null && exam.bestScore !== undefined
                ? `${formatScore(exam.bestScore)}/10`
                : '—'}
            </strong>
          </div>
        </div>

        {(exam.openAt || exam.closeAt) && (
          <div className="space-y-0.5 text-xs text-[#475569]">
            {exam.openAt && <p>Mở đề: {formatDateTime(exam.openAt)}</p>}
            {exam.closeAt && <p>Đóng đề: {formatDateTime(exam.closeAt)}</p>}
          </div>
        )}
      </CardBody>

      <CardFooter className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {hasInProgress ? (
            <Link to={resolvedTakePath}>
              <Button size="sm">
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Tiếp tục làm bài</span>
              </Button>
            </Link>
          ) : exam.canStart ? (
            <Link to={resolvedTakePath}>
              <Button size="sm">
                {attemptsUsed > 0 ? (
                  <>
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Làm lại</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Làm bài</span>
                  </>
                )}
              </Button>
            </Link>
          ) : null}

          {resultAttemptId ? (
            <Link to={`/student/attempts/${resultAttemptId}/result`}>
              <Button variant="secondary" size="sm">
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Xem kết quả</span>
              </Button>
            </Link>
          ) : exam.notOpenedYet ? (
            <span className="text-xs text-[#475569]">Chưa đến thời gian mở đề</span>
          ) : null}
        </div>
      </CardFooter>
    </Card>
  );
}
