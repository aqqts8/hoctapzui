import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { BarChart3, Clock, Download, Eye, Pencil } from 'lucide-react';
import { examApi } from '../../api/examApi';
import { getApiErrorMessage } from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import {
  downloadBlobResponse,
  formatDurationSeconds,
  formatScore,
} from '../../utils/format';
import { Button } from '../../components/common/Button';
import { Card, CardBody, CardHeader } from '../../components/common/Card';
import { ErrorBanner } from '../../components/common/ErrorBanner';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { MathText } from '../../components/common/MathText';
import { PageHeader } from '../../components/common/PageHeader';
import { StatusBadge } from '../../components/common/StatusBadge';
import { AttemptDetailModal } from '../../components/teacher/AttemptDetailModal';

const QUESTION_TYPE_LABELS = {
  mcq: 'Trắc nghiệm',
  true_false: 'Đúng/Sai 4 ý',
  short_answer: 'Trả lời ngắn',
  essay: 'Tự luận',
};

function getDistributionBarColor(label) {
  const str = String(label || '');
  if (str.startsWith('9') || str.startsWith('8')) return 'bg-[#16A34A]';
  if (str.startsWith('6') || str.startsWith('5')) return 'bg-[#1E6BF1]';
  return 'bg-[#D97706]';
}

function normalizeRatePercent(rawRate) {
  const num = Number(rawRate ?? 0);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 10) / 10;
}

export function TeacherExamResultsPage() {
  const { id } = useParams();
  const toast = useToast();

  const [selectedClassId, setSelectedClassId] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState(false);

  const [selectedStudentRow, setSelectedStudentRow] = useState(null);

  const loadResults = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await examApi.getResults(
        id,
        selectedClassId ? { classId: selectedClassId } : {}
      );
      setData(res);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Không thể tải thống kê và bảng điểm.'));
    } finally {
      setLoading(false);
    }
  }, [id, selectedClassId]);

  useEffect(() => {
    loadResults();
  }, [loadResults]);

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const response = await examApi.exportResults(
        id,
        selectedClassId ? { classId: selectedClassId } : {}
      );
      downloadBlobResponse(response, `ket-qua-${id}.csv`);
      toast.success('Đã xuất bảng điểm (.csv).');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể xuất file bảng điểm.'));
    } finally {
      setExporting(false);
    }
  };

  const exam = data?.exam;
  const classes = data?.classes || [];
  const rows = data?.rows || [];
  const summary = data?.summary || {};
  const scoreDistribution = data?.scoreDistribution || [];
  const questionAnalytics = data?.questionAnalytics || [];

  const submittedCount =
    summary.submittedCount ?? rows.filter((r) => r.submissionStatus === 'Đã nộp').length;
  const inProgressCount =
    summary.inProgressCount ?? rows.filter((r) => r.submissionStatus === 'Đang làm dở').length;
  const notStartedCount =
    summary.notStartedCount ?? rows.filter((r) => r.submissionStatus === 'Chưa làm').length;
  const averageScore = summary.averageScore ?? null;
  const highestScore = summary.highestScore ?? null;
  const pendingManualCount =
    summary.pendingManualCount ??
    rows.filter(
      (r) =>
        r.gradingStatus === 'pending_manual' ||
        r.bestAttempt?.gradingStatus === 'pending_manual' ||
        (r.attempts || []).some((a) => a.gradingStatus === 'pending_manual')
    ).length;

  const maxBucketCount = useMemo(
    () => Math.max(1, ...scoreDistribution.map((b) => Number(b.count) || 0)),
    [scoreDistribution]
  );

  const hardestQuestions = useMemo(() => {
    if (!Array.isArray(questionAnalytics) || questionAnalytics.length === 0) return [];
    return [...questionAnalytics]
      .sort((a, b) => {
        const aAttempts = a.answeredCount ?? a.attemptCount ?? 0;
        const bAttempts = b.answeredCount ?? b.attemptCount ?? 0;
        if (aAttempts === 0 && bAttempts > 0) return 1;
        if (bAttempts === 0 && aAttempts > 0) return -1;
        return normalizeRatePercent(a.correctRate) - normalizeRatePercent(b.correctRate);
      })
      .slice(0, 6);
  }, [questionAnalytics]);

  if (loading && !data) {
    return <LoadingSkeleton rows={4} />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumb={
          <span>
            <Link to="/teacher/exams" className="text-[#1E6BF1] hover:underline">
              Đề của tôi
            </Link>{' '}
            / Bảng điểm
          </span>
        }
        title={exam?.title ? `Bảng điểm: ${exam.title}` : 'Bảng điểm bài kiểm tra'}
        subtitle="Theo dõi tiến độ làm bài, phổ điểm, phân tích câu hay sai và chấm tự luận"
        actions={
          <>
            <select
              aria-label="Lọc kết quả theo lớp"
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="h-9 rounded-md border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
            >
              <option value="">
                {exam?.isPublic ? 'Tất cả thí sinh' : 'Tất cả lớp được giao'}
              </option>
              {classes.map((cls) => (
                <option key={cls._id} value={cls._id}>
                  {cls.name}
                </option>
              ))}
            </select>
            <Button variant="secondary" onClick={handleExportCsv} loading={exporting}>
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Xuất bảng điểm (.csv)</span>
            </Button>
            <Link to={`/teacher/exams/${id}/edit`}>
              <Button variant="secondary">
                <Pencil className="h-4 w-4" aria-hidden="true" />
                <span>Cấu hình đề</span>
              </Button>
            </Link>
          </>
        }
      />

      <ErrorBanner message={error} onRetry={loadResults} />

      {pendingManualCount > 0 && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950"
        >
          <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" aria-hidden="true" />
          <div>
            <p className="font-semibold">
              Có {pendingManualCount} học sinh đang chờ chấm điểm phần tự luận
            </p>
            <p className="mt-0.5 text-amber-900">
              Bấm nút <strong>Xem</strong> ở hàng học sinh tương ứng để chấm điểm và nhận xét trực
              tiếp từng câu tự luận.
            </p>
          </div>
        </div>
      )}

      {/* Summary Stats */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card>
          <CardBody>
            <p className="text-xs font-medium text-[#475569]">Đã nộp bài</p>
            <p className="mt-1 text-2xl font-semibold text-[#16A34A] tabular-nums">
              {submittedCount}
            </p>
            {pendingManualCount > 0 && (
              <p className="mt-0.5 text-xs text-[#D97706] tabular-nums">
                Chờ chấm tự luận: {pendingManualCount}
              </p>
            )}
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <p className="text-xs font-medium text-[#475569]">Chưa làm bài</p>
            <p className="mt-1 text-2xl font-semibold text-[#64748B] tabular-nums">
              {notStartedCount}
            </p>
            {inProgressCount > 0 && (
              <p className="mt-0.5 text-xs text-[#D97706] tabular-nums">
                Đang làm dở: {inProgressCount}
              </p>
            )}
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <p className="text-xs font-medium text-[#475569]">Điểm trung bình</p>
            <p className="mt-1 text-2xl font-semibold text-[#0F172A] tabular-nums">
              {averageScore !== null && averageScore !== undefined
                ? formatScore(averageScore)
                : '—'}
            </p>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <p className="text-xs font-medium text-[#475569]">Điểm cao nhất</p>
            <p className="mt-1 text-2xl font-semibold text-[#1E6BF1] tabular-nums">
              {highestScore !== null && highestScore !== undefined
                ? formatScore(highestScore)
                : '—'}
            </p>
          </CardBody>
        </Card>
      </div>

      {/* Phổ điểm & Phân tích câu hay sai */}
      <Card>
        <CardHeader className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-[#1E6BF1]" aria-hidden="true" />
            <h2 className="text-base font-semibold text-[#0F172A]">
              Phổ điểm &amp; Phân tích câu hay sai
            </h2>
          </div>
          <span className="text-xs text-[#475569] tabular-nums">
            Thống kê trên {submittedCount} bài đã nộp
          </span>
        </CardHeader>
        <CardBody>
          {submittedCount === 0 &&
          scoreDistribution.every((b) => !b.count) &&
          hardestQuestions.length === 0 ? (
            <p className="text-sm text-[#64748B]">
              Chưa có bài nộp hoàn tất để thống kê phổ điểm và câu hay sai.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Score Histogram */}
              <div className="lg:col-span-5 space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-[#475569]">
                  Phổ điểm (thang 10)
                </h3>
                {scoreDistribution.length === 0 ? (
                  <p className="text-xs text-[#64748B]">Chưa có dữ liệu phổ điểm.</p>
                ) : (
                  <div className="space-y-2.5">
                    {scoreDistribution.map((bucket) => {
                      const count = Number(bucket.count) || 0;
                      const widthPct = Math.round((count / maxBucketCount) * 100);
                      const sharePct =
                        submittedCount > 0 ? Math.round((count / submittedCount) * 100) : 0;

                      return (
                        <div key={bucket.label} className="flex items-center gap-3 text-xs">
                          <span className="w-16 shrink-0 font-medium text-[#475569] tabular-nums">
                            {bucket.label}
                          </span>
                          <div className="h-5 flex-1 overflow-hidden rounded bg-[#F1F5F9]">
                            <div
                              className={`h-full rounded transition-all ${getDistributionBarColor(
                                bucket.label
                              )}`}
                              style={{ width: `${count > 0 ? Math.max(widthPct, 4) : 0}%` }}
                            />
                          </div>
                          <span className="w-20 shrink-0 text-right font-semibold text-[#0F172A] tabular-nums">
                            {count} ({sharePct}%)
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Hardest / Lowest Accuracy Questions */}
              <div className="lg:col-span-7 space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-[#475569]">
                  Câu hỏi tỷ lệ đúng thấp nhất
                </h3>
                {hardestQuestions.length === 0 ? (
                  <p className="text-xs text-[#64748B]">Chưa có dữ liệu phân tích từng câu hỏi.</p>
                ) : (
                  <div className="space-y-2.5">
                    {hardestQuestions.map((q, idx) => {
                      const orderNum = q.orderIndex ?? q.questionNumber ?? q.number ?? idx + 1;
                      const rate = normalizeRatePercent(q.correctRate);
                      const totalAttempts = q.attemptCount ?? q.answeredCount ?? submittedCount;
                      const wrong =
                        q.wrongCount ??
                        Math.max(0, totalAttempts - Math.round((totalAttempts * rate) / 100));
                      const qType = q.questionType || 'mcq';
                      const rateColor =
                        rate < 40
                          ? 'text-[#DC2626]'
                          : rate < 70
                            ? 'text-[#D97706]'
                            : 'text-[#16A34A]';
                      const barColor =
                        rate < 40
                          ? 'bg-[#DC2626]'
                          : rate < 70
                            ? 'bg-[#D97706]'
                            : 'bg-[#16A34A]';

                      return (
                        <div
                          key={q.questionId || orderNum}
                          className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 space-y-1.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="font-semibold text-[#0F172A] shrink-0">
                                Câu {orderNum}
                              </span>
                              <span className="rounded border border-[#E2E8F0] bg-white px-1.5 py-0.5 text-[10px] font-medium text-[#475569] shrink-0">
                                {QUESTION_TYPE_LABELS[qType] || QUESTION_TYPE_LABELS.mcq}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0 tabular-nums">
                              <span className="text-[#475569]">
                                Sai {wrong}/{totalAttempts}
                              </span>
                              <span className={`font-semibold ${rateColor}`}>{rate}% đúng</span>
                            </div>
                          </div>
                          {q.content && (
                            <p className="truncate text-xs text-[#475569]">
                              <MathText text={q.content} />
                            </p>
                          )}
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
                            <div
                              className={`h-full rounded-full ${barColor}`}
                              style={{ width: `${Math.min(100, Math.max(0, rate))}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </CardBody>
      </Card>

      {/* Results Table */}
      <Card className="overflow-hidden">
        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569] whitespace-nowrap">
                <th className="px-4 py-3 w-12">STT</th>
                <th className="px-4 py-3">Học sinh</th>
                <th className="px-4 py-3">Lớp</th>
                <th className="px-4 py-3">Trạng thái</th>
                <th className="px-4 py-3">Điểm (/10)</th>
                <th className="px-4 py-3">Thời gian làm</th>
                <th className="px-4 py-3">Thoát trang</th>
                <th className="px-4 py-3 text-right">Chi tiết</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-sm text-[#475569]">
                    {exam?.isPublic
                      ? 'Chưa có thí sinh nào tham gia làm bài kiểm tra công khai này.'
                      : 'Chưa có học sinh nào trong lớp được giao bài kiểm tra này.'}
                  </td>
                </tr>
              ) : (
                rows.map((row, idx) => {
                  const fullName = row.student?.fullName || row.fullName || 'Học sinh';
                  const email = row.student?.email || row.email || '';
                  const school = row.student?.school || '';
                  const className = row.className || row.class?.name || '—';
                  const status = row.submissionStatus || row.status || 'Chưa làm';
                  const attemptsCount = row.attemptsCount ?? row.attempts?.length ?? 0;
                  const tabSwitches = row.maxTabSwitchCount ?? row.bestAttempt?.tabSwitchCount ?? 0;
                  const durationSeconds = row.bestAttempt?.durationSeconds;
                  const rowGradingStatus =
                    row.gradingStatus ||
                    row.bestAttempt?.gradingStatus ||
                    ((row.attempts || []).some((a) => a.gradingStatus === 'pending_manual')
                      ? 'pending_manual'
                      : '');

                  return (
                    <tr
                      key={row.student?._id || row.bestAttempt?._id || row.attempts?.[0]?._id || `row-${idx}`}
                      className="hover:bg-slate-50/70"
                    >
                      <td className="px-4 py-3 text-[#475569] tabular-nums whitespace-nowrap">
                        {idx + 1}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="font-medium text-[#0F172A] whitespace-nowrap">{fullName}</p>
                          {row.isGuest ? (
                            <span className="inline-flex items-center rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">
                              Thí sinh tự do
                            </span>
                          ) : row.isExternal ? (
                            <span className="inline-flex items-center rounded border border-[#C7DBFF] bg-[#EEF4FF] px-1.5 py-0.5 text-[10px] font-medium text-[#1E6BF1]">
                              Ngoài lớp
                            </span>
                          ) : null}
                        </div>
                        {(email || school) && (
                          <p className="text-xs text-[#475569]">
                            {email || school}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-[#475569] whitespace-nowrap">{className}</td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusBadge status={status} />
                          {rowGradingStatus === 'pending_manual' && (
                            <span className="inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-[#D97706]">
                              <Clock className="h-3 w-3" aria-hidden="true" />
                              Chờ chấm
                            </span>
                          )}
                          {rowGradingStatus === 'graded' && (
                            <span className="inline-flex items-center rounded border border-green-200 bg-green-50 px-1.5 py-0.5 text-[11px] font-medium text-[#16A34A]">
                              Đã chấm
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-semibold text-[#0F172A] tabular-nums whitespace-nowrap">
                        {row.bestScore !== null && row.bestScore !== undefined
                          ? formatScore(row.bestScore)
                          : '—'}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#475569] whitespace-nowrap">
                        {formatDurationSeconds(durationSeconds)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {tabSwitches > 0 ? (
                          <StatusBadge status="warning" label={`${tabSwitches} lần`} />
                        ) : (
                          <span className="text-xs text-[#475569] tabular-nums">0 lần</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {attemptsCount > 0 ? (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setSelectedStudentRow(row)}
                          >
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              {rowGradingStatus === 'pending_manual'
                                ? `Chấm (${attemptsCount})`
                                : `Xem (${attemptsCount})`}
                            </span>
                          </Button>
                        ) : (
                          <span className="text-xs text-[#64748B]">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <AttemptDetailModal
        isOpen={Boolean(selectedStudentRow)}
        onClose={() => setSelectedStudentRow(null)}
        studentRow={selectedStudentRow}
        onGraded={loadResults}
      />
    </div>
  );
}
