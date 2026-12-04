import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Database, Plus, Search, Shuffle } from 'lucide-react';
import { questionBankApi } from '../../api/questionBankApi';
import { getApiErrorMessage } from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import {
  DEFAULT_SUBJECTS,
  DIFFICULTY_BADGE_CLASSES,
  DIFFICULTY_LABEL_MAP,
  DIFFICULTY_OPTIONS,
  THPT_GRADES,
} from '../../utils/questionBankMeta';
import { Button } from '../common/Button';
import { ErrorBanner } from '../common/ErrorBanner';
import { LoadingSkeleton } from '../common/LoadingSkeleton';
import { MathText } from '../common/MathText';

export function QuestionBankPickerPanel({
  onAppendQuestions,
  subjects = DEFAULT_SUBJECTS,
  disabled = false,
}) {
  const toast = useToast();

  const [scope, setScope] = useState('all'); // 'all' | 'personal' | 'system'
  const [grade, setGrade] = useState('all');
  const [subject, setSubject] = useState('all');
  const [difficulty, setDifficulty] = useState('');
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [page, setPage] = useState(1);

  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedMap, setSelectedMap] = useState(new Map());
  const [drawMode, setDrawMode] = useState('simple'); // 'simple' | 'matrix'
  const [randomCount, setRandomCount] = useState(10);
  const [matrixCounts, setMatrixCounts] = useState({
    nhan_biet: 4,
    thong_hieu: 3,
    van_dung: 2,
    van_dung_cao: 1,
  });
  const [drawing, setDrawing] = useState(false);

  const loadQuestions = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await questionBankApi.list({
        scope,
        grade: grade === 'all' ? undefined : grade,
        subject: subject === 'all' ? undefined : subject,
        difficulty: difficulty || undefined,
        search: appliedSearch || undefined,
        page,
        limit: 15,
      });
      setItems(data?.questions || []);
      setPagination(data?.pagination || { page: 1, total: 0, totalPages: 1 });
    } catch (err) {
      setError(getApiErrorMessage(err, 'Không thể tải câu hỏi từ ngân hàng đề.'));
    } finally {
      setLoading(false);
    }
  }, [scope, grade, subject, difficulty, appliedSearch, page]);

  useEffect(() => {
    loadQuestions();
  }, [loadQuestions]);

  const toggleSelect = (q) => {
    setSelectedMap((prev) => {
      const next = new Map(prev);
      if (next.has(q._id)) {
        next.delete(q._id);
      } else {
        next.set(q._id, q);
      }
      return next;
    });
  };

  const handleInsertSelected = () => {
    const picked = [...selectedMap.values()];
    if (picked.length === 0) return;
    onAppendQuestions(picked);
    setSelectedMap(new Map());
  };

  const handleDrawRandom = async () => {
    setDrawing(true);
    try {
      let payload;
      let requestedTotal = 0;

      if (drawMode === 'matrix') {
        const cleanMatrix = {
          nhan_biet: Math.max(0, Number(matrixCounts.nhan_biet) || 0),
          thong_hieu: Math.max(0, Number(matrixCounts.thong_hieu) || 0),
          van_dung: Math.max(0, Number(matrixCounts.van_dung) || 0),
          van_dung_cao: Math.max(0, Number(matrixCounts.van_dung_cao) || 0),
        };
        requestedTotal =
          cleanMatrix.nhan_biet +
          cleanMatrix.thong_hieu +
          cleanMatrix.van_dung +
          cleanMatrix.van_dung_cao;
        if (requestedTotal < 1 || requestedTotal > 100) {
          toast.error('Tổng số câu hỏi rút theo ma trận phải từ 1 đến 100.');
          return;
        }
        payload = {
          scope,
          grade: grade === 'all' ? undefined : grade,
          subject: subject === 'all' ? undefined : subject,
          search: appliedSearch || undefined,
          matrix: cleanMatrix,
        };
      } else {
        const count = Number(randomCount);
        if (!Number.isInteger(count) || count < 1 || count > 100) {
          toast.error('Số câu rút ngẫu nhiên phải từ 1 đến 100.');
          return;
        }
        requestedTotal = count;
        payload = {
          scope,
          grade: grade === 'all' ? undefined : grade,
          subject: subject === 'all' ? undefined : subject,
          difficulty: difficulty || undefined,
          search: appliedSearch || undefined,
          count,
        };
      }

      const data = await questionBankApi.drawRandom(payload);
      const drawn = data?.questions || [];
      if (drawn.length === 0) {
        toast.error('Không tìm thấy câu hỏi nào phù hợp với bộ lọc hiện tại.');
        return;
      }
      onAppendQuestions(drawn);
      if (drawn.length < requestedTotal) {
        toast.success(`Đã rút tối đa ${drawn.length}/${requestedTotal} câu hiện có theo tiêu chí.`);
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể rút câu hỏi ngẫu nhiên.'));
    } finally {
      setDrawing(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Scope & Filters */}
      <div className="space-y-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-md border border-[#E2E8F0] bg-white p-0.5">
            {[
              { id: 'all', label: 'Tất cả nguồn' },
              { id: 'personal', label: 'Đề của tôi' },
              { id: 'system', label: 'Ngân hàng đề' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setScope(tab.id);
                  setPage(1);
                }}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                  scope === tab.id
                    ? 'bg-[#1E6BF1] text-white'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <span className="text-xs text-[#475569]">
            Tìm thấy <strong>{pagination.total}</strong> câu hỏi
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
          <div className="sm:col-span-4 flex gap-1.5">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#64748B]"
                aria-hidden="true"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    setPage(1);
                    setAppliedSearch(search.trim());
                  }
                }}
                placeholder="Tìm nội dung, chuyên đề..."
                className="h-8 w-full rounded-md border border-[#E2E8F0] bg-white pl-8 pr-2.5 text-xs focus:border-[#1E6BF1] focus:outline-none"
              />
            </div>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setPage(1);
                setAppliedSearch(search.trim());
              }}
            >
              Tìm
            </Button>
          </div>

          <div className="sm:col-span-3">
            <select
              value={grade}
              onChange={(e) => {
                setGrade(e.target.value);
                setPage(1);
              }}
              className="h-8 w-full rounded-md border border-[#E2E8F0] bg-white px-2 text-xs focus:border-[#1E6BF1] focus:outline-none"
            >
              <option value="all">Tất cả khối lớp</option>
              {THPT_GRADES.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-3">
            <select
              value={subject}
              onChange={(e) => {
                setSubject(e.target.value);
                setPage(1);
              }}
              className="h-8 w-full rounded-md border border-[#E2E8F0] bg-white px-2 text-xs focus:border-[#1E6BF1] focus:outline-none"
            >
              <option value="all">Tất cả môn học</option>
              {subjects.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <select
              value={difficulty}
              onChange={(e) => {
                setDifficulty(e.target.value);
                setPage(1);
              }}
              className="h-8 w-full rounded-md border border-[#E2E8F0] bg-white px-2 text-xs focus:border-[#1E6BF1] focus:outline-none"
            >
              <option value="">Mọi mức độ</option>
              {DIFFICULTY_OPTIONS.map((d) => (
                <option key={d.value} value={d.value}>
                  {d.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Random draw bar (Simple or 4-Level Matrix) */}
        <div className="space-y-2 border-t border-[#E2E8F0] pt-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-medium text-[#0F172A]">Bốc đề ngẫu nhiên:</span>
              <button
                type="button"
                onClick={() => setDrawMode('simple')}
                className={`rounded px-2 py-0.5 font-medium ${
                  drawMode === 'simple'
                    ? 'bg-blue-100 text-[#1E6BF1]'
                    : 'text-[#475569] hover:bg-slate-200/60'
                }`}
              >
                Theo số câu
              </button>
              <button
                type="button"
                onClick={() => setDrawMode('matrix')}
                className={`rounded px-2 py-0.5 font-medium ${
                  drawMode === 'matrix'
                    ? 'bg-blue-100 text-[#1E6BF1]'
                    : 'text-[#475569] hover:bg-slate-200/60'
                }`}
              >
                Theo ma trận 4 mức độ
              </button>
            </div>

            {selectedMap.size > 0 && (
              <Button size="sm" onClick={handleInsertSelected} disabled={disabled}>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Thêm {selectedMap.size} câu đã chọn</span>
              </Button>
            )}
          </div>

          {drawMode === 'simple' ? (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <input
                type="number"
                min={1}
                max={100}
                value={randomCount}
                onChange={(e) => setRandomCount(e.target.value)}
                disabled={disabled}
                className="h-8 w-16 rounded-md border border-[#E2E8F0] bg-white px-2 text-center text-xs focus:border-[#1E6BF1] focus:outline-none"
              />
              <span className="text-[#475569]">câu theo bộ lọc hiện tại</span>
              <Button
                size="sm"
                variant="secondary"
                loading={drawing}
                disabled={disabled}
                onClick={handleDrawRandom}
              >
                <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Rút & Thêm vào đề</span>
              </Button>
            </div>
          ) : (
            <div className="flex flex-wrap items-end gap-2 text-xs">
              {DIFFICULTY_OPTIONS.map((lvl) => (
                <div key={lvl.value}>
                  <label className="mb-1 block text-[11px] text-[#475569]">{lvl.label}</label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    value={matrixCounts[lvl.value]}
                    onChange={(e) =>
                      setMatrixCounts((prev) => ({ ...prev, [lvl.value]: e.target.value }))
                    }
                    className="h-8 w-16 rounded-md border border-[#E2E8F0] bg-white px-2 text-center text-xs focus:border-[#1E6BF1] focus:outline-none"
                  />
                </div>
              ))}
              <Button
                size="sm"
                variant="secondary"
                loading={drawing}
                disabled={disabled}
                onClick={handleDrawRandom}
              >
                <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Rút theo ma trận</span>
              </Button>
            </div>
          )}
        </div>
      </div>

      <ErrorBanner message={error} onRetry={loadQuestions} />

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : items.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[#CBD5E1] py-8 text-center text-xs text-[#64748B]">
          <Database className="mx-auto mb-2 h-6 w-6 text-[#94A3B8]" aria-hidden="true" />
          Không tìm thấy câu hỏi nào phù hợp với điều kiện lọc.
        </div>
      ) : (
        <div className="space-y-2.5">
          {items.map((q) => {
            const checked = selectedMap.has(q._id);
            const diffKey = q.difficulty || 'thong_hieu';
            return (
              <label
                key={q._id}
                className={`block cursor-pointer rounded-lg border p-3 transition-colors ${
                  checked
                    ? 'border-[#1E6BF1] bg-[#EEF4FF]/40'
                    : 'border-[#E2E8F0] bg-white hover:bg-slate-50/60'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={disabled}
                    onChange={() => toggleSelect(q)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[#1E6BF1]"
                  />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-1.5 py-0.5 font-medium text-[#0F172A]">
                        {q.subject}
                      </span>
                      {q.grade && (
                        <span className="rounded border border-[#E2E8F0] bg-white px-1.5 py-0.5 text-[#475569]">
                          {q.grade}
                        </span>
                      )}
                      <span
                        className={`rounded border px-1.5 py-0.5 font-medium ${
                          DIFFICULTY_BADGE_CLASSES[diffKey] || DIFFICULTY_BADGE_CLASSES.thong_hieu
                        }`}
                      >
                        {DIFFICULTY_LABEL_MAP[diffKey] || 'Thông hiểu'}
                      </span>
                      {q.topic && (
                        <span className="rounded border border-[#E2E8F0] bg-white px-1.5 py-0.5 text-[#475569]">
                          {q.topic}
                        </span>
                      )}
                      <span className="text-[#64748B]">
                        {q.scope === 'system' ? 'Ngân hàng đề' : 'Đề của tôi'}
                      </span>
                    </div>

                    <p className="text-sm font-medium text-[#0F172A]">
                      <MathText text={q.content} />
                    </p>

                    <div className="grid grid-cols-1 gap-1 sm:grid-cols-2 text-xs">
                      {q.options.map((opt) => {
                        const isCorrect = q.correctAnswer === opt.key;
                        return (
                          <div
                            key={opt.key}
                            className={`flex items-center gap-1.5 rounded px-2 py-0.5 ${
                              isCorrect ? 'text-[#16A34A] font-medium bg-green-50' : 'text-[#475569]'
                            }`}
                          >
                            {isCorrect && <CheckCircle2 className="h-3 w-3 shrink-0" />}
                            <span>
                              <strong>{opt.key}.</strong> <MathText text={opt.text} />
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </label>
            );
          })}

          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 text-xs text-[#475569]">
              <span>
                Trang {pagination.page} / {pagination.totalPages}
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Trang trước
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={page >= pagination.totalPages}
                  onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                >
                  Trang sau
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
