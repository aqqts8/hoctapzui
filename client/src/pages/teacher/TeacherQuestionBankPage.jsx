import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BookOpen,
  CheckCircle2,
  ClipboardPlus,
  Copy,
  Database,
  FileUp,
  Pencil,
  Plus,
  Search,
  Shuffle,
  Trash2,
} from 'lucide-react';
import { questionBankApi } from '../../api/questionBankApi';
import { getApiErrorMessage } from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import {
  DEFAULT_SUBJECTS,
  DIFFICULTY_BADGE_CLASSES,
  DIFFICULTY_LABEL_MAP,
  DIFFICULTY_OPTIONS,
  SOURCE_TYPE_LABELS,
  THPT_GRADES,
} from '../../utils/questionBankMeta';
import { Button } from '../../components/common/Button';
import { Card, CardBody } from '../../components/common/Card';
import { ConfirmModal } from '../../components/common/ConfirmModal';
import { EmptyState } from '../../components/common/EmptyState';
import { ErrorBanner } from '../../components/common/ErrorBanner';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { MathText } from '../../components/common/MathText';
import { Modal } from '../../components/common/Modal';
import { PageHeader } from '../../components/common/PageHeader';
import { DocumentImportPanel } from '../../components/teacher/DocumentImportPanel';
import { PublicBankExamsPanel } from '../../components/teacher/PublicBankExamsPanel';
import { QuestionBankModal } from '../../components/teacher/QuestionBankModal';

export function TeacherQuestionBankPage() {
  const toast = useToast();
  const navigate = useNavigate();

  const [workspaceTab, setWorkspaceTab] = useState('exams'); // 'exams' | 'questions'
  const [approvedBankCount, setApprovedBankCount] = useState(0);

  const [scope, setScope] = useState('system'); // 'personal' | 'system'
  const [grade, setGrade] = useState('all');
  const [subject, setSubject] = useState('all');
  const [difficulty, setDifficulty] = useState('');
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [page, setPage] = useState(1);

  const [meta, setMeta] = useState({
    subjects: DEFAULT_SUBJECTS,
    grades: THPT_GRADES,
    counts: { personal: 0, system: 0, total: 0 },
    bySubject: {},
    aiAvailable: false,
  });
  const [questions, setQuestions] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedMap, setSelectedMap] = useState(new Map());
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [editorModalOpen, setEditorModalOpen] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState(null);

  const [deletingQuestion, setDeletingQuestion] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [bulkDeletingOpen, setBulkDeletingOpen] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);

  const [randomModalOpen, setRandomModalOpen] = useState(false);
  const [randomConfig, setRandomConfig] = useState({
    scope: 'all',
    grade: 'all',
    subject: 'all',
    mode: 'matrix', // 'simple' | 'matrix'
    difficulty: '',
    count: 15,
    matrix: {
      nhan_biet: 5,
      thong_hieu: 5,
      van_dung: 3,
      van_dung_cao: 2,
    },
    title: '',
  });
  const [generatingExam, setGeneratingExam] = useState(false);

  const loadMeta = useCallback(async () => {
    try {
      const data = await questionBankApi.getMeta();
      setMeta({
        subjects: data?.subjects?.length ? data.subjects : DEFAULT_SUBJECTS,
        grades: data?.grades?.length ? data.grades : THPT_GRADES,
        counts: data?.counts || { personal: 0, system: 0, total: 0 },
        bySubject: data?.bySubject || {},
        aiAvailable: Boolean(data?.aiAvailable),
      });
    } catch {
      // Non-blocking stats load
    }
  }, []);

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
        limit: 20,
      });
      setQuestions(data?.questions || []);
      setPagination(data?.pagination || { page: 1, total: 0, totalPages: 1 });
    } catch (err) {
      setError(getApiErrorMessage(err, 'Không thể tải danh sách câu hỏi.'));
    } finally {
      setLoading(false);
    }
  }, [scope, grade, subject, difficulty, appliedSearch, page]);

  useEffect(() => {
    loadMeta();
  }, [loadMeta]);

  useEffect(() => {
    loadQuestions();
  }, [loadQuestions]);

  const refreshAll = async () => {
    await Promise.all([loadMeta(), loadQuestions()]);
  };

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

  const toggleSelectPage = () => {
    const allSelectedOnPage = questions.length > 0 && questions.every((q) => selectedMap.has(q._id));
    setSelectedMap((prev) => {
      const next = new Map(prev);
      if (allSelectedOnPage) {
        questions.forEach((q) => next.delete(q._id));
      } else {
        questions.forEach((q) => next.set(q._id, q));
      }
      return next;
    });
  };

  const handleCopyToPersonal = async (ids) => {
    if (!ids.length) return;
    setBulkBusy(true);
    try {
      const res = await questionBankApi.copyToPersonal(ids);
      toast.success(res?.message || `Đã sao chép ${ids.length} câu về Đề của tôi.`);
      setSelectedMap(new Map());
      await loadMeta();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể sao chép câu hỏi.'));
    } finally {
      setBulkBusy(false);
    }
  };

  const handleDeleteOne = async () => {
    if (!deletingQuestion) return;
    setDeleting(true);
    try {
      await questionBankApi.remove(deletingQuestion._id);
      toast.success('Đã xóa câu hỏi khỏi Đề của tôi.');
      setSelectedMap((prev) => {
        const next = new Map(prev);
        next.delete(deletingQuestion._id);
        return next;
      });
      setDeletingQuestion(null);
      await refreshAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể xóa câu hỏi.'));
    } finally {
      setDeleting(false);
    }
  };

  const handleBulkDelete = async () => {
    const personalIds = [...selectedMap.values()]
      .filter((q) => q.scope === 'personal')
      .map((q) => q._id);
    if (personalIds.length === 0) return;

    setBulkBusy(true);
    try {
      const res = await questionBankApi.bulkDelete(personalIds);
      toast.success(res?.message || `Đã xóa ${personalIds.length} câu hỏi.`);
      setSelectedMap(new Map());
      setBulkDeletingOpen(false);
      await refreshAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể xóa các câu hỏi đã chọn.'));
    } finally {
      setBulkBusy(false);
    }
  };

  const handleCreateExamFromSelected = () => {
    const chosen = [...selectedMap.values()];
    if (chosen.length === 0) return;
    navigate('/teacher/exams/new', {
      state: {
        initialQuestions: chosen,
        suggestedSubject: subject !== 'all' ? subject : chosen[0]?.subject || '',
        suggestedGrade: grade !== 'all' ? grade : chosen[0]?.grade || '',
        suggestedTitle:
          subject !== 'all' ? `Đề kiểm tra ${subject} (${chosen.length} câu)` : '',
      },
    });
  };

  const handleGenerateRandomExam = async (e) => {
    e.preventDefault();
    let payload;
    if (randomConfig.mode === 'matrix') {
      const cleanMatrix = {
        nhan_biet: Math.max(0, Number(randomConfig.matrix.nhan_biet) || 0),
        thong_hieu: Math.max(0, Number(randomConfig.matrix.thong_hieu) || 0),
        van_dung: Math.max(0, Number(randomConfig.matrix.van_dung) || 0),
        van_dung_cao: Math.max(0, Number(randomConfig.matrix.van_dung_cao) || 0),
      };
      const total =
        cleanMatrix.nhan_biet +
        cleanMatrix.thong_hieu +
        cleanMatrix.van_dung +
        cleanMatrix.van_dung_cao;
      if (total < 1 || total > 100) {
        toast.error('Tổng số câu hỏi trong ma trận phải từ 1 đến 100.');
        return;
      }
      payload = {
        scope: randomConfig.scope,
        grade: randomConfig.grade === 'all' ? undefined : randomConfig.grade,
        subject: randomConfig.subject === 'all' ? undefined : randomConfig.subject,
        matrix: cleanMatrix,
      };
    } else {
      const count = Number(randomConfig.count);
      if (!Number.isInteger(count) || count < 1 || count > 100) {
        toast.error('Số lượng câu hỏi phải từ 1 đến 100.');
        return;
      }
      payload = {
        scope: randomConfig.scope,
        grade: randomConfig.grade === 'all' ? undefined : randomConfig.grade,
        subject: randomConfig.subject === 'all' ? undefined : randomConfig.subject,
        difficulty: randomConfig.difficulty || undefined,
        count,
      };
    }

    setGeneratingExam(true);
    try {
      const data = await questionBankApi.drawRandom(payload);
      const drawn = data?.questions || [];
      if (drawn.length === 0) {
        toast.error('Không có câu hỏi nào phù hợp với tiêu chí đã chọn.');
        return;
      }

      const defaultTitle =
        randomConfig.title.trim() ||
        (randomConfig.subject !== 'all'
          ? `Đề kiểm tra ${randomConfig.subject} (${drawn.length} câu)`
          : `Đề thi thử THPT tổng hợp (${drawn.length} câu)`);

      setRandomModalOpen(false);
      navigate('/teacher/exams/new', {
        state: {
          initialQuestions: drawn,
          suggestedSubject: randomConfig.subject !== 'all' ? randomConfig.subject : '',
          suggestedGrade: randomConfig.grade !== 'all' ? randomConfig.grade : '',
          suggestedTitle: defaultTitle,
        },
      });
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể tạo đề ngẫu nhiên.'));
    } finally {
      setGeneratingExam(false);
    }
  };

  const selectedList = [...selectedMap.values()];
  const selectedPersonalCount = selectedList.filter((q) => q.scope === 'personal').length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Ngân hàng đề"
        subtitle="Kho đề thi THPT đã được Quản trị viên kiểm duyệt và hệ thống câu hỏi theo khối lớp, môn học"
        actions={
          workspaceTab === 'questions' ? (
            <>
              <Button variant="secondary" onClick={() => setRandomModalOpen(true)}>
                <Shuffle className="h-4 w-4" aria-hidden="true" />
                <span>Tạo đề ngẫu nhiên</span>
              </Button>
              <Button variant="secondary" onClick={() => setImportModalOpen(true)}>
                <FileUp className="h-4 w-4" aria-hidden="true" />
                <span>Import tài liệu</span>
              </Button>
              <Button
                onClick={() => {
                  setEditingQuestion(null);
                  setEditorModalOpen(true);
                }}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Thêm câu hỏi</span>
              </Button>
            </>
          ) : (
            <Button variant="secondary" onClick={() => setWorkspaceTab('questions')}>
              <Shuffle className="h-4 w-4" aria-hidden="true" />
              <span>Kho câu hỏi lẻ ({meta.counts.total})</span>
            </Button>
          )
        }
      />

      {/* Primary Workspace Switcher */}
      <div
        role="tablist"
        aria-label="Không gian Ngân hàng đề"
        className="inline-flex rounded-lg border border-[#E2E8F0] bg-white p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={workspaceTab === 'exams'}
          onClick={() => setWorkspaceTab('exams')}
          className={`rounded-md px-4 py-2 text-sm font-medium transition-colors ${
            workspaceTab === 'exams'
              ? 'bg-[#1E6BF1] text-white'
              : 'text-[#475569] hover:text-[#0F172A]'
          }`}
        >
          Bộ đề Ngân hàng đề {approvedBankCount > 0 ? `(${approvedBankCount})` : ''}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={workspaceTab === 'questions'}
          onClick={() => setWorkspaceTab('questions')}
          className={`rounded-md px-4 py-2 text-sm font-medium transition-colors ${
            workspaceTab === 'questions'
              ? 'bg-[#1E6BF1] text-white'
              : 'text-[#475569] hover:text-[#0F172A]'
          }`}
        >
          Kho câu hỏi lẻ ({meta.counts.total} câu)
        </button>
      </div>

      {workspaceTab === 'exams' ? (
        <PublicBankExamsPanel onSummaryUpdate={setApprovedBankCount} />
      ) : (
        <>
      {/* Overview Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardBody className="flex items-center gap-3.5 py-4">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#EEF4FF] text-[#1E6BF1]">
              <Database className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs text-[#475569]">Đề của tôi (câu hỏi riêng)</p>
              <p className="text-xl font-semibold text-[#0F172A] tabular-nums">
                {meta.counts.personal} câu
              </p>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardBody className="flex items-center gap-3.5 py-4">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
              <BookOpen className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs text-[#475569]">Ngân hàng đề</p>
              <p className="text-xl font-semibold text-[#0F172A] tabular-nums">
                {meta.counts.system} câu
              </p>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardBody className="flex items-center gap-3.5 py-4">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-[#D97706]">
              <ClipboardPlus className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs text-[#475569]">Tổng nguồn câu hỏi khả dụng</p>
              <p className="text-xl font-semibold text-[#0F172A] tabular-nums">
                {meta.counts.total} câu • {meta.subjects.length} môn THPT
              </p>
            </div>
          </CardBody>
        </Card>
      </div>

      {/* Tabs & Filters */}
      <Card>
        <CardBody className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-[#E2E8F0] pb-3">
            <div
              role="tablist"
              className="inline-flex rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-0.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={scope === 'personal'}
                onClick={() => {
                  setScope('personal');
                  setPage(1);
                }}
                className={`rounded px-3.5 py-1.5 text-xs font-medium transition-colors ${
                  scope === 'personal'
                    ? 'bg-white text-[#0F172A] border border-[#E2E8F0]'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                Đề của tôi ({meta.counts.personal})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={scope === 'system'}
                onClick={() => {
                  setScope('system');
                  setPage(1);
                }}
                className={`rounded px-3.5 py-1.5 text-xs font-medium transition-colors ${
                  scope === 'system'
                    ? 'bg-white text-[#0F172A] border border-[#E2E8F0]'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                Ngân hàng đề ({meta.counts.system})
              </button>
            </div>

            {selectedList.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-[#1E6BF1]">
                  Đã chọn {selectedList.length} câu
                </span>
                <Button size="sm" onClick={handleCreateExamFromSelected}>
                  <ClipboardPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Tạo đề từ câu đã chọn</span>
                </Button>
                {scope === 'system' && (
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={bulkBusy}
                    onClick={() => handleCopyToPersonal(selectedList.map((q) => q._id))}
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Lưu về Đề của tôi</span>
                  </Button>
                )}
                {scope === 'personal' && selectedPersonalCount > 0 && (
                  <Button
                    size="sm"
                    variant="danger-outline"
                    onClick={() => setBulkDeletingOpen(true)}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Xóa ({selectedPersonalCount})</span>
                  </Button>
                )}
              </div>
            )}
          </div>

          {/* Subject quick pills */}
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => {
                setSubject('all');
                setPage(1);
              }}
              className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                subject === 'all'
                  ? 'border-[#1E6BF1] bg-[#EEF4FF] text-[#1E6BF1]'
                  : 'border-[#E2E8F0] bg-white text-[#475569] hover:bg-slate-50'
              }`}
            >
              Tất cả môn
            </button>
            {meta.subjects.map((subj) => {
              const cnt =
                scope === 'personal'
                  ? meta.bySubject[subj]?.personal || 0
                  : meta.bySubject[subj]?.system || 0;
              return (
                <button
                  key={subj}
                  type="button"
                  onClick={() => {
                    setSubject(subj);
                    setPage(1);
                  }}
                  className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                    subject === subj
                      ? 'border-[#1E6BF1] bg-[#EEF4FF] text-[#1E6BF1]'
                      : 'border-[#E2E8F0] bg-white text-[#475569] hover:bg-slate-50'
                  }`}
                >
                  {subj} {cnt > 0 ? `(${cnt})` : ''}
                </button>
              );
            })}
          </div>

          {/* Search, Grade & Difficulty Filter */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
            <div className="sm:col-span-5 flex gap-2">
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#64748B]"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      setPage(1);
                      setAppliedSearch(search.trim());
                    }
                  }}
                  placeholder="Tìm kiếm nội dung câu hỏi, chuyên đề..."
                  className="h-9 w-full rounded-md border border-[#E2E8F0] bg-white pl-9 pr-3 text-sm focus:border-[#1E6BF1] focus:outline-none"
                />
              </div>
              <Button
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
                aria-label="Lọc theo khối lớp"
                className="h-9 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm focus:border-[#1E6BF1] focus:outline-none"
              >
                <option value="all">Tất cả khối lớp</option>
                {meta.grades.map((g) => (
                  <option key={g} value={g}>
                    {g}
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
                aria-label="Lọc theo mức độ"
                className="h-9 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm focus:border-[#1E6BF1] focus:outline-none"
              >
                <option value="">Mọi mức độ</option>
                {DIFFICULTY_OPTIONS.map((d) => (
                  <option key={d.value} value={d.value}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2 flex items-center justify-end">
              {questions.length > 0 && (
                <Button size="sm" variant="secondary" onClick={toggleSelectPage}>
                  {questions.every((q) => selectedMap.has(q._id))
                    ? 'Bỏ chọn trang'
                    : 'Chọn trang'}
                </Button>
              )}
            </div>
          </div>
        </CardBody>
      </Card>

      <ErrorBanner message={error} onRetry={loadQuestions} />

      {loading ? (
        <LoadingSkeleton rows={5} />
      ) : questions.length === 0 ? (
        <EmptyState
          icon={Database}
          title={
            scope === 'personal'
              ? 'Đề của tôi chưa có câu hỏi phù hợp'
              : 'Không tìm thấy câu hỏi trong Ngân hàng đề'
          }
          description={
            scope === 'personal'
              ? 'Hãy import nhanh đề thi từ Word, PDF, Excel, JSON hoặc sao chép câu hỏi từ Ngân hàng đề.'
              : 'Thử thay đổi bộ lọc khối lớp, môn học, mức độ hoặc từ khóa tìm kiếm.'
          }
          action={
            scope === 'personal' ? (
              <div className="flex flex-wrap justify-center gap-2">
                <Button onClick={() => setImportModalOpen(true)}>
                  <FileUp className="h-4 w-4" aria-hidden="true" />
                  <span>Import từ tài liệu</span>
                </Button>
                <Button variant="secondary" onClick={() => setScope('system')}>
                  <span>Khám phá Ngân hàng đề ({meta.counts.system} câu)</span>
                </Button>
              </div>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-3">
          {questions.map((q) => {
            const isSelected = selectedMap.has(q._id);
            const diffKey = q.difficulty || 'thong_hieu';
            const isPersonal = q.scope === 'personal';

            return (
              <Card
                key={q._id}
                className={isSelected ? 'border-[#1E6BF1] ring-1 ring-[#1E6BF1]' : ''}
              >
                <CardBody className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelect(q)}
                        aria-label={`Chọn câu hỏi: ${q.content}`}
                        className="mt-1 h-4 w-4 shrink-0 accent-[#1E6BF1]"
                      />
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs">
                          <span className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 font-medium text-[#0F172A]">
                            {q.subject}
                          </span>
                          {q.grade && (
                            <span className="rounded border border-[#E2E8F0] bg-white px-2 py-0.5 text-[#475569]">
                              {q.grade}
                            </span>
                          )}
                          <span
                            className={`rounded border px-2 py-0.5 font-medium ${
                              DIFFICULTY_BADGE_CLASSES[diffKey] || DIFFICULTY_BADGE_CLASSES.thong_hieu
                            }`}
                          >
                            {DIFFICULTY_LABEL_MAP[diffKey] || 'Thông hiểu'}
                          </span>
                          {q.topic && (
                            <span className="rounded border border-[#E2E8F0] bg-white px-2 py-0.5 text-[#475569]">
                              {q.topic}
                            </span>
                          )}
                          <span className="text-[#64748B]">
                            • {SOURCE_TYPE_LABELS[q.sourceType] || q.sourceType}
                            {q.sourceFileName ? ` (${q.sourceFileName})` : ''}
                          </span>
                        </div>
                        <p className="text-sm font-medium text-[#0F172A] whitespace-pre-line">
                          <MathText text={q.content} />
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {isPersonal ? (
                        <>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => {
                              setEditingQuestion(q);
                              setEditorModalOpen(true);
                            }}
                            title="Chỉnh sửa"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                          <Button
                            size="sm"
                            variant="danger-outline"
                            onClick={() => setDeletingQuestion(q)}
                            title="Xóa"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                        </>
                      ) : (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => handleCopyToPersonal([q._id])}
                          title="Sao chép về Đề của tôi để tùy biến"
                        >
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Lưu về Đề của tôi</span>
                        </Button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 pl-7">
                    {q.options.map((opt) => {
                      const isCorrect = q.correctAnswer === opt.key;
                      return (
                        <div
                          key={opt.key}
                          className={`flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs ${
                            isCorrect
                              ? 'border-[#16A34A] bg-green-50 text-[#16A34A] font-medium'
                              : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]'
                          }`}
                        >
                          {isCorrect && <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />}
                          <span>
                            <strong>{opt.key}.</strong> <MathText text={opt.text} />
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {q.explanation && (
                    <p className="pl-7 text-xs text-[#475569]">
                      <strong>Lời giải:</strong> <MathText text={q.explanation} />
                    </p>
                  )}
                </CardBody>
              </Card>
            );
          })}

          {pagination.totalPages > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] bg-white px-4 py-3 text-xs text-[#475569]">
              <span>
                Hiển thị trang <strong>{pagination.page}</strong> /{' '}
                <strong>{pagination.totalPages}</strong> (tổng {pagination.total} câu hỏi)
              </span>
              <div className="flex items-center gap-2">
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

      {/* Document Import Modal */}
      <Modal
        isOpen={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        size="xl"
        title="Import bài thi đa định dạng vào Đề của tôi"
      >
        <DocumentImportPanel
          mode="bank"
          subjects={meta.subjects}
          aiAvailable={meta.aiAvailable}
          defaultSubject={subject !== 'all' ? subject : meta.subjects[0]}
          defaultGrade={grade !== 'all' ? grade : 'Lớp 12'}
          onSavedToBank={async () => {
            setImportModalOpen(false);
            setScope('personal');
            setPage(1);
            await refreshAll();
          }}
        />
      </Modal>

      {/* Single Question Create/Edit Modal */}
      <QuestionBankModal
        isOpen={editorModalOpen}
        onClose={() => setEditorModalOpen(false)}
        initialQuestion={editingQuestion}
        subjects={meta.subjects}
        onSaved={async (_q, wasEdit) => {
          toast.success(
            wasEdit ? 'Đã cập nhật câu hỏi.' : 'Đã thêm câu hỏi vào Đề của tôi.'
          );
          if (!wasEdit) {
            setScope('personal');
            setPage(1);
          }
          await refreshAll();
        }}
      />

      {/* Random / Matrix Exam Generator Modal */}
      <Modal
        isOpen={randomModalOpen}
        onClose={() => setRandomModalOpen(false)}
        size="md"
        title="Tạo đề ngẫu nhiên từ Ngân hàng đề"
      >
        <form onSubmit={handleGenerateRandomExam} className="space-y-4">
          <p className="text-xs text-[#475569]">
            Chọn tiêu chí khối lớp, môn học và số lượng câu theo từng mức độ nhận thức để hệ thống
            tự động bốc đề.
          </p>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#475569]">
              Tên đề thi dự kiến (tùy chọn)
            </label>
            <input
              type="text"
              value={randomConfig.title}
              onChange={(e) => setRandomConfig((p) => ({ ...p, title: e.target.value }))}
              placeholder="VD: Đề thi thử THPT - Môn Toán..."
              className="h-9 w-full rounded-md border border-[#E2E8F0] px-3 text-sm focus:border-[#1E6BF1] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#475569]">Nguồn câu hỏi</label>
              <select
                value={randomConfig.scope}
                onChange={(e) => setRandomConfig((p) => ({ ...p, scope: e.target.value }))}
                className="h-9 w-full rounded-md border border-[#E2E8F0] bg-white px-2 text-xs focus:border-[#1E6BF1] focus:outline-none"
              >
                <option value="all">Cả hai nguồn</option>
                <option value="personal">Đề của tôi</option>
                <option value="system">Ngân hàng đề</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#475569]">Khối lớp</label>
              <select
                value={randomConfig.grade}
                onChange={(e) => setRandomConfig((p) => ({ ...p, grade: e.target.value }))}
                className="h-9 w-full rounded-md border border-[#E2E8F0] bg-white px-2 text-xs focus:border-[#1E6BF1] focus:outline-none"
              >
                <option value="all">Tất cả khối</option>
                {meta.grades.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#475569]">Môn học</label>
              <select
                value={randomConfig.subject}
                onChange={(e) => setRandomConfig((p) => ({ ...p, subject: e.target.value }))}
                className="h-9 w-full rounded-md border border-[#E2E8F0] bg-white px-2 text-xs focus:border-[#1E6BF1] focus:outline-none"
              >
                <option value="all">Tất cả môn</option>
                {meta.subjects.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
            <div className="flex items-center gap-2 text-xs">
              <span className="font-medium text-[#0F172A]">Kiểu bốc đề:</span>
              <button
                type="button"
                onClick={() => setRandomConfig((p) => ({ ...p, mode: 'matrix' }))}
                className={`rounded px-2.5 py-1 font-medium ${
                  randomConfig.mode === 'matrix'
                    ? 'bg-[#1E6BF1] text-white'
                    : 'bg-white border border-[#E2E8F0] text-[#475569]'
                }`}
              >
                Ma trận 4 mức độ
              </button>
              <button
                type="button"
                onClick={() => setRandomConfig((p) => ({ ...p, mode: 'simple' }))}
                className={`rounded px-2.5 py-1 font-medium ${
                  randomConfig.mode === 'simple'
                    ? 'bg-[#1E6BF1] text-white'
                    : 'bg-white border border-[#E2E8F0] text-[#475569]'
                }`}
              >
                Tổng số câu
              </button>
            </div>

            {randomConfig.mode === 'matrix' ? (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {DIFFICULTY_OPTIONS.map((lvl) => (
                  <div key={lvl.value}>
                    <label className="mb-1 block text-[11px] font-medium text-[#475569]">
                      {lvl.label}
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={50}
                      value={randomConfig.matrix[lvl.value]}
                      onChange={(e) =>
                        setRandomConfig((p) => ({
                          ...p,
                          matrix: { ...p.matrix, [lvl.value]: e.target.value },
                        }))
                      }
                      className="h-9 w-full rounded-md border border-[#E2E8F0] bg-white px-2 text-center text-sm focus:border-[#1E6BF1] focus:outline-none"
                    />
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#475569]">Mức độ</label>
                  <select
                    value={randomConfig.difficulty}
                    onChange={(e) =>
                      setRandomConfig((p) => ({ ...p, difficulty: e.target.value }))
                    }
                    className="h-9 w-full rounded-md border border-[#E2E8F0] bg-white px-2.5 text-sm focus:border-[#1E6BF1] focus:outline-none"
                  >
                    <option value="">Ngẫu nhiên mọi mức độ</option>
                    {DIFFICULTY_OPTIONS.map((d) => (
                      <option key={d.value} value={d.value}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#475569]">
                    Số lượng câu
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={randomConfig.count}
                    onChange={(e) => setRandomConfig((p) => ({ ...p, count: e.target.value }))}
                    className="h-9 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm focus:border-[#1E6BF1] focus:outline-none"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 border-t border-[#E2E8F0] pt-3">
            <Button
              variant="secondary"
              onClick={() => setRandomModalOpen(false)}
              disabled={generatingExam}
            >
              Hủy
            </Button>
            <Button type="submit" loading={generatingExam}>
              <Shuffle className="h-4 w-4" aria-hidden="true" />
              <span>Tạo đề ngay</span>
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        isOpen={Boolean(deletingQuestion)}
        onClose={() => setDeletingQuestion(null)}
        onConfirm={handleDeleteOne}
        title="Xóa câu hỏi"
        message="Bạn có chắc muốn xóa câu hỏi này khỏi Đề của tôi?"
        confirmLabel="Xóa câu hỏi"
        confirmVariant="danger"
        loading={deleting}
      />

      <ConfirmModal
        isOpen={bulkDeletingOpen}
        onClose={() => setBulkDeletingOpen(false)}
        onConfirm={handleBulkDelete}
        title="Xóa nhiều câu hỏi"
        message={`Bạn có chắc muốn xóa ${selectedPersonalCount} câu hỏi đã chọn khỏi Đề của tôi?`}
        confirmLabel="Xóa tất cả"
        confirmVariant="danger"
        loading={bulkBusy}
      />
        </>
      )}
    </div>
  );
}
