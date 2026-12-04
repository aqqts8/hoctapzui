import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Copy,
  Plus,
  Save,
  ScanSearch,
  Send,
  XCircle,
} from 'lucide-react';
import { classApi } from '../../api/classApi';
import { examApi } from '../../api/examApi';
import { questionBankApi } from '../../api/questionBankApi';
import { getApiErrorMessage } from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import { toIsoFromLocalInput, toLocalDateTimeInput } from '../../utils/format';
import { DEFAULT_SUBJECTS } from '../../utils/questionBankMeta';
import { getExamStatusMeta } from '../../utils/examStatusMeta';
import { Button } from '../../components/common/Button';
import { Card, CardBody, CardHeader } from '../../components/common/Card';
import { ErrorBanner } from '../../components/common/ErrorBanner';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { PageHeader } from '../../components/common/PageHeader';
import { DuplicateReportPanel } from '../../components/teacher/DuplicateReportPanel';
import { ExamConfigPanel } from '../../components/teacher/ExamConfigPanel';
import { QuestionCardEditor } from '../../components/teacher/QuestionCardEditor';
import { DocumentImportPanel } from '../../components/teacher/DocumentImportPanel';
import { QuestionBankPickerPanel } from '../../components/teacher/QuestionBankPickerPanel';

const VALID_QUESTION_TYPES = ['mcq', 'true_false', 'short_answer', 'essay'];

function normalizeQuestionForEditor(q = {}, preserveId = false) {
  const questionType = VALID_QUESTION_TYPES.includes(q.questionType) ? q.questionType : 'mcq';
  const subMap = new Map(
    (q.subQuestions || []).map((s) => [String(s?.key || '').toLowerCase(), s])
  );
  const normalizedOptions =
    Array.isArray(q.options) && q.options.length >= 2 && q.options.length <= 4
      ? q.options.map((o, idx) => ({
          key: ['A', 'B', 'C', 'D'][idx] || o.key,
          text: o?.text || '',
        }))
      : ['A', 'B', 'C', 'D'].map((key) => {
          const found = (q.options || []).find((o) => o.key === key);
          return { key, text: found?.text || '' };
        });

  return {
    ...(preserveId && q._id ? { _id: q._id } : {}),
    questionType,
    points: Number(q.points) > 0 ? Number(q.points) : 1,
    media: q.media?.url ? { ...q.media } : null,
    content: q.content || '',
    options: normalizedOptions,
    correctAnswer: q.correctAnswer || normalizedOptions[0]?.key || 'A',
    subQuestions: ['a', 'b', 'c', 'd'].map((key) => {
      const found = subMap.get(key);
      return {
        key,
        text: found?.text || '',
        isTrue: typeof found?.isTrue === 'boolean' ? found.isTrue : false,
      };
    }),
    correctText: q.correctText || '',
    acceptedAnswers: Array.isArray(q.acceptedAnswers) ? [...q.acceptedAnswers] : [],
    sampleAnswer: q.sampleAnswer || '',
    explanation: q.explanation || '',
  };
}

function createEmptyQuestion(questionType = 'mcq') {
  return normalizeQuestionForEditor({ questionType });
}

function isQuestionEmptyPlaceholder(q) {
  if (!q) return false;
  return (
    !String(q.content || '').trim() &&
    !q.media?.url &&
    (q.options || []).every((o) => !String(o.text || '').trim()) &&
    !(q.subQuestions || []).some((s) => String(s.text || '').trim()) &&
    !String(q.correctText || '').trim() &&
    !String(q.sampleAnswer || '').trim()
  );
}

export function TeacherExamEditorPage() {
  const { id } = useParams();
  const isEditing = Boolean(id);
  const [searchParams] = useSearchParams();
  const preselectedClassId = searchParams.get('classId');
  const location = useLocation();
  const navigate = useNavigate();
  const toast = useToast();

  const initialBankState = !isEditing ? location.state : null;

  const [classes, setClasses] = useState([]);
  const [bankMeta, setBankMeta] = useState({
    subjects: DEFAULT_SUBJECTS,
    aiAvailable: false,
  });
  const [loading, setLoading] = useState(true);
  const [savingMode, setSavingMode] = useState(''); // '' | 'save' | 'submit'
  const [cloning, setCloning] = useState(false);
  const [error, setError] = useState('');
  const [hasAttempts, setHasAttempts] = useState(false);
  const [examStatusMeta, setExamStatusMeta] = useState({
    status: 'private',
    rejectionReason: '',
    duplicateReport: null,
  });
  const [activeTab, setActiveTab] = useState('manual'); // 'manual' | 'import' | 'bank'

  const [duplicateReport, setDuplicateReport] = useState(null);
  const [checkingDuplicates, setCheckingDuplicates] = useState(false);
  const [ignoredDupIndices, setIgnoredDupIndices] = useState(new Set());

  const [config, setConfig] = useState({
    title: initialBankState?.suggestedTitle || '',
    description: '',
    subject: initialBankState?.suggestedSubject || '',
    grade: initialBankState?.suggestedGrade || '',
    classIds: preselectedClassId ? [preselectedClassId] : [],
    durationMinutes: 45,
    openAt: '',
    closeAt: '',
    maxAttempts: 1,
    maxTabSwitches: 3,
    shuffleQuestions: false,
    shuffleOptions: false,
    allowReview: true,
    requireFullscreen: true,
    isPublic: false,
  });

  const [questions, setQuestions] = useState(() => {
    const incoming = initialBankState?.initialQuestions;
    if (Array.isArray(incoming) && incoming.length > 0) {
      return incoming.map((q) => normalizeQuestionForEditor(q));
    }
    return [createEmptyQuestion()];
  });

  const isStatusLocked =
    isEditing && ['pending', 'approved'].includes(examStatusMeta.status);
  const questionsLocked = hasAttempts || isStatusLocked;

  const loadInitialData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [clsRes, metaRes] = await Promise.all([
        classApi.getAll(),
        questionBankApi.getMeta().catch(() => null),
      ]);
      setClasses(clsRes?.classes || []);
      if (metaRes) {
        setBankMeta({
          subjects: metaRes.subjects?.length ? metaRes.subjects : DEFAULT_SUBJECTS,
          aiAvailable: Boolean(metaRes.aiAvailable),
        });
      }

      if (isEditing) {
        const examRes = await examApi.getById(id);
        const exam = examRes?.exam;
        if (!exam) throw new Error('Không tìm thấy đề kiểm tra.');
        setHasAttempts(Boolean(exam.hasAttempts));
        setExamStatusMeta({
          status: exam.status || 'private',
          rejectionReason: exam.rejectionReason || '',
          duplicateReport: exam.duplicateReport || null,
        });
        if (exam.duplicateReport) {
          setDuplicateReport(exam.duplicateReport);
        }
        setConfig({
          title: exam.title || '',
          description: exam.description || '',
          subject: exam.subject || '',
          grade: exam.grade || '',
          classIds: (exam.classIds || []).map((c) => (typeof c === 'object' ? c._id : c)),
          durationMinutes: exam.durationMinutes ?? 45,
          openAt: toLocalDateTimeInput(exam.openAt),
          closeAt: toLocalDateTimeInput(exam.closeAt),
          maxAttempts: exam.maxAttempts ?? 1,
          maxTabSwitches: exam.maxTabSwitches ?? 3,
          shuffleQuestions: Boolean(exam.shuffleQuestions),
          shuffleOptions: Boolean(exam.shuffleOptions),
          allowReview: exam.allowReview !== false,
          requireFullscreen: exam.requireFullscreen !== false,
          isPublic: Boolean(exam.isPublic),
        });
        setQuestions(
          exam.questions?.length
            ? exam.questions.map((q) => normalizeQuestionForEditor(q, true))
            : [createEmptyQuestion()]
        );
      }
    } catch (err) {
      setError(getApiErrorMessage(err, 'Không thể tải dữ liệu đề kiểm tra.'));
    } finally {
      setLoading(false);
    }
  }, [id, isEditing]);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  const handleConfigChange = (field, value) => {
    setConfig((prev) => ({ ...prev, [field]: value }));
  };

  const handleQuestionChange = (index, updated) => {
    setQuestions((prev) => prev.map((q, idx) => (idx === index ? updated : q)));
  };

  const handleMoveQuestion = (index, delta) => {
    setQuestions((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const handleRemoveQuestion = (index) => {
    setQuestions((prev) => {
      if (prev.length <= 1) {
        toast.error('Đề kiểm tra phải có ít nhất 1 câu hỏi.');
        return prev;
      }
      return prev.filter((_, idx) => idx !== index);
    });
    setDuplicateReport(null);
  };

  const handleRemoveDuplicateIndices = (indices) => {
    const removeSet = new Set(indices);
    const remaining = questions.filter((_, idx) => !removeSet.has(idx));
    if (remaining.length === 0) {
      toast.error('Cần giữ lại ít nhất 1 câu hỏi trong đề.');
      return;
    }
    setQuestions(remaining);
    setDuplicateReport(null);
    setIgnoredDupIndices(new Set());
    toast.success(`Đã xóa ${questions.length - remaining.length} câu trùng khỏi đề.`);
  };

  const handleRunDuplicateCheck = async (targetQuestions = questions) => {
    const nonEmpty = targetQuestions.filter((q) => String(q.content || '').trim());
    if (nonEmpty.length === 0) {
      toast.error('Vui lòng nhập ít nhất 1 câu hỏi có nội dung để kiểm tra.');
      return;
    }
    setCheckingDuplicates(true);
    try {
      const data = await examApi.checkDuplicates({
        questions: targetQuestions,
        subject: config.subject || '',
        examId: id || undefined,
      });
      setDuplicateReport(data?.report || null);
      setIgnoredDupIndices(new Set());
      if (data?.report?.hasDuplicates) {
        toast.info(
          `Phát hiện ${data.report.duplicateCount} câu nghi ngờ trùng lặp. Vui lòng xem chi tiết bên dưới.`
        );
      } else {
        toast.success('Không phát hiện câu hỏi nào bị trùng lặp.');
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể kiểm tra trùng lặp câu hỏi.'));
    } finally {
      setCheckingDuplicates(false);
    }
  };

  const handleAppendImported = (importedQuestions, detectedMeta) => {
    const normalized = importedQuestions.map((q) => normalizeQuestionForEditor(q));

    setQuestions((prev) => {
      const hasOnlyEmptyPlaceholder = prev.length === 1 && isQuestionEmptyPlaceholder(prev[0]);
      return hasOnlyEmptyPlaceholder ? normalized : [...prev, ...normalized];
    });
    if (detectedMeta) {
      setConfig((prev) => ({
        ...prev,
        subject: prev.subject || detectedMeta.subject || '',
        grade: prev.grade || detectedMeta.grade || '',
      }));
    }
    setActiveTab('manual');
    setDuplicateReport(null);
    toast.success(`Đã thêm ${normalized.length} câu hỏi vào đề thi.`);
  };

  const handleCloneExam = async () => {
    if (!id) return;
    setCloning(true);
    try {
      const data = await examApi.clone(id);
      toast.success('Đã nhân bản thành bản mới trong Đề của tôi để chỉnh sửa.');
      navigate(`/teacher/exams/${data.exam._id}/edit`);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể nhân bản đề kiểm tra.'));
    } finally {
      setCloning(false);
    }
  };

  const validateBeforeSave = (requireSubjectForBank = false) => {
    if (!config.title.trim()) return 'Vui lòng nhập tên bài kiểm tra.';
    if (requireSubjectForBank && !String(config.subject || '').trim()) {
      return 'Vui lòng chọn Môn học trước khi gửi đề lên Ngân hàng đề.';
    }
    if (config.durationMinutes < 1) return 'Thời gian làm bài phải từ 1 phút trở lên.';
    if (config.openAt && config.closeAt) {
      if (new Date(config.openAt) >= new Date(config.closeAt)) {
        return 'Thời điểm đóng đề phải sau thời điểm mở đề.';
      }
    }
    if (!questionsLocked) {
      if (questions.length === 0) return 'Đề thi phải có ít nhất 1 câu hỏi.';
      for (let i = 0; i < questions.length; i += 1) {
        const q = questions[i];
        const qType = q.questionType || 'mcq';
        const pts = Number(q.points);
        if (!Number.isFinite(pts) || pts < 0.1 || pts > 100) {
          return `Câu ${i + 1}: Điểm câu phải từ 0.1 đến 100.`;
        }
        if (!String(q.content || '').trim()) {
          return `Câu ${i + 1}: Chưa nhập nội dung câu hỏi.`;
        }

        if (qType === 'mcq') {
          const opts = q.options || [];
          if (opts.length < 2 || opts.length > 4) {
            return `Câu ${i + 1}: Cần có từ 2 đến 4 lựa chọn.`;
          }
          for (const opt of opts) {
            if (!String(opt.text || '').trim()) {
              return `Câu ${i + 1}: Chưa nhập nội dung đáp án ${opt.key}.`;
            }
          }
          if (!opts.map((o) => o.key).includes(q.correctAnswer)) {
            return `Câu ${i + 1}: Chưa chọn đáp án đúng.`;
          }
        } else if (qType === 'true_false') {
          const subs = q.subQuestions || [];
          if (subs.length !== 4) {
            return `Câu ${i + 1}: Câu Đúng/Sai phải có đủ 4 ý a, b, c, d.`;
          }
          for (const sub of subs) {
            if (!String(sub.text || '').trim()) {
              return `Câu ${i + 1}: Chưa nhập nội dung ý ${sub.key}).`;
            }
            if (typeof sub.isTrue !== 'boolean') {
              return `Câu ${i + 1}: Chưa chọn Đúng hoặc Sai cho ý ${sub.key}).`;
            }
          }
        } else if (qType === 'short_answer') {
          if (!String(q.correctText || '').trim()) {
            return `Câu ${i + 1}: Chưa nhập đáp án chuẩn cho câu trả lời ngắn.`;
          }
        }
      }
    }
    return '';
  };

  const serializeQuestionForApi = (q) => {
    const qType = q.questionType || 'mcq';
    const base = {
      ...(q._id ? { _id: q._id } : {}),
      questionType: qType,
      points: Number(q.points) || 1,
      media: q.media?.url ? q.media : null,
      content: String(q.content || '').trim(),
      explanation: String(q.explanation || '').trim(),
    };

    if (qType === 'mcq') {
      base.options = (q.options || []).map((o) => ({
        key: o.key,
        text: String(o.text || '').trim(),
      }));
      base.correctAnswer = q.correctAnswer;
    } else if (qType === 'true_false') {
      base.subQuestions = (q.subQuestions || []).map((s) => ({
        key: s.key,
        text: String(s.text || '').trim(),
        isTrue: Boolean(s.isTrue),
      }));
    } else if (qType === 'short_answer') {
      base.correctText = String(q.correctText || '').trim();
      base.acceptedAnswers = (q.acceptedAnswers || [])
        .map((a) => String(a || '').trim())
        .filter(Boolean);
    } else if (qType === 'essay') {
      base.sampleAnswer = String(q.sampleAnswer || '').trim();
    }

    return base;
  };

  const persistExam = async (alsoSubmitToBank = false) => {
    if (isStatusLocked) return;
    const validationErr = validateBeforeSave(alsoSubmitToBank);
    if (validationErr) {
      setError(validationErr);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setError('');
    setSavingMode(alsoSubmitToBank ? 'submit' : 'save');
    try {
      const payload = {
        title: config.title.trim(),
        description: config.description.trim(),
        subject: config.subject || '',
        grade: config.grade || '',
        classIds: config.classIds,
        durationMinutes: Number(config.durationMinutes),
        openAt: toIsoFromLocalInput(config.openAt),
        closeAt: toIsoFromLocalInput(config.closeAt),
        maxAttempts: Number(config.maxAttempts),
        maxTabSwitches: Number(config.maxTabSwitches),
        shuffleQuestions: config.shuffleQuestions,
        shuffleOptions: config.shuffleOptions,
        allowReview: config.allowReview,
        requireFullscreen: config.requireFullscreen !== false,
        isPublic: Boolean(config.isPublic),
      };

      if (!questionsLocked) {
        payload.questions = questions.map(serializeQuestionForApi);
      }

      let savedExam;
      if (isEditing) {
        const res = await examApi.update(id, payload);
        savedExam = res?.exam;
      } else {
        const res = await examApi.create(payload);
        savedExam = res?.exam;
      }

      if (alsoSubmitToBank && savedExam?._id) {
        const submitRes = await examApi.submitForReview(savedExam._id);
        toast.success(
          submitRes?.message || 'Đã lưu và gửi đề lên Ngân hàng đề chờ Quản trị viên duyệt.'
        );
      } else {
        toast.success(isEditing ? 'Đã lưu thay đổi vào Đề của tôi.' : 'Đã tạo đề mới trong Đề của tôi.');
      }

      navigate('/teacher/exams');
    } catch (err) {
      setError(getApiErrorMessage(err, 'Không thể lưu bài kiểm tra.'));
    } finally {
      setSavingMode('');
    }
  };

  const dupMatchMap = useMemo(() => {
    const map = new Map();
    for (const m of duplicateReport?.matches || []) {
      if (!ignoredDupIndices.has(m.questionIndex)) {
        map.set(m.questionIndex, m);
      }
    }
    return map;
  }, [duplicateReport, ignoredDupIndices]);

  const totalPoints = useMemo(
    () =>
      questions.reduce((sum, q) => {
        const pts = Number(q.points);
        return sum + (Number.isFinite(pts) && pts > 0 ? pts : 0);
      }, 0),
    [questions]
  );

  if (loading) {
    return <LoadingSkeleton rows={5} />;
  }

  const statusMeta = getExamStatusMeta(examStatusMeta.status);

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        persistExam(false);
      }}
      className="space-y-6"
    >
      <PageHeader
        breadcrumb={
          <span>
            <Link to="/teacher/exams" className="text-[#1E6BF1] hover:underline">
              Đề của tôi
            </Link>{' '}
            / {isEditing ? 'Chi tiết đề' : 'Tạo đề mới'}
          </span>
        }
        title={isEditing ? 'Chỉnh sửa đề thi' : 'Tạo đề thi mới'}
        subtitle="Soạn đề chuẩn THPT 2025 (Trắc nghiệm, Đúng/Sai 4 ý, Trả lời ngắn, Tự luận), kiểm tra trùng lặp và lưu hoặc gửi Ngân hàng đề"
        actions={
          <>
            {isEditing && (
              <span
                className={`inline-flex items-center rounded border px-2.5 py-1 text-xs font-medium ${statusMeta.badgeClass}`}
              >
                {statusMeta.label}
              </span>
            )}
            <Link to="/teacher/exams">
              <Button variant="secondary">Quay lại</Button>
            </Link>
            {isStatusLocked ? (
              <Button type="button" onClick={handleCloneExam} loading={cloning}>
                <Copy className="h-4 w-4" aria-hidden="true" />
                <span>Nhân bản thành bản mới</span>
              </Button>
            ) : (
              <>
                <Button
                  type="button"
                  variant="secondary"
                  loading={savingMode === 'submit'}
                  disabled={Boolean(savingMode)}
                  onClick={() => persistExam(true)}
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {examStatusMeta.status === 'rejected'
                      ? 'Lưu & Gửi lại duyệt'
                      : 'Lưu & Gửi Ngân hàng đề'}
                  </span>
                </Button>
                <Button type="submit" loading={savingMode === 'save'} disabled={Boolean(savingMode)}>
                  <Save className="h-4 w-4" aria-hidden="true" />
                  <span>{isEditing ? 'Lưu thay đổi' : 'Lưu vào Đề của tôi'}</span>
                </Button>
              </>
            )}
          </>
        }
      />

      <ErrorBanner message={error} />

      {isStatusLocked && (
        <div
          role="status"
          className="flex flex-col gap-3 rounded-lg border border-[#C7DBFF] bg-[#EEF4FF] p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5 text-sm text-[#1E40AF]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold">
                {examStatusMeta.status === 'approved'
                  ? 'Đề đã được phê duyệt lên Ngân hàng đề'
                  : 'Đề đang chờ Quản trị viên xét duyệt'}
              </p>
              <p className="mt-0.5 text-xs">
                Hệ thống khóa chỉnh sửa trực tiếp bản đang duyệt/công khai. Hãy nhân bản thành bản
                mới trong Đề của tôi nếu bạn muốn chỉnh sửa hoặc giao lớp với cấu hình mới.
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            loading={cloning}
            onClick={handleCloneExam}
            className="shrink-0"
          >
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Nhân bản thành bản mới</span>
          </Button>
        </div>
      )}

      {!isStatusLocked && examStatusMeta.status === 'rejected' && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4">
          <div className="flex items-start gap-2.5 text-sm text-[#DC2626]">
            <XCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold">Đề chưa đạt phê duyệt lên Ngân hàng đề</p>
              <p className="mt-0.5 text-xs text-red-800">
                <strong>Lý do từ Quản trị viên:</strong>{' '}
                {examStatusMeta.rejectionReason || 'Không đạt yêu cầu kiểm duyệt.'}
              </p>
              <p className="mt-1 text-xs text-red-700">
                Hãy chỉnh sửa lại nội dung bên dưới và bấm &ldquo;Lưu &amp; Gửi lại duyệt&rdquo;.
              </p>
            </div>
          </div>
        </div>
      )}

      {!isStatusLocked && isEditing && hasAttempts && (
        <div
          role="status"
          className="flex flex-col gap-3 rounded-lg border border-amber-300 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5 text-sm text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" aria-hidden="true" />
            <div>
              <p className="font-semibold">Đã khóa chỉnh sửa nội dung câu hỏi</p>
              <p className="mt-0.5 text-xs text-amber-800">
                Đề thi này đã có học sinh làm bài. Bạn vẫn có thể sửa lịch mở/đóng đề, thời gian
                hoặc lớp áp dụng, hoặc nhân bản thành đề mới để sửa câu hỏi.
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            loading={cloning}
            onClick={handleCloneExam}
            className="shrink-0"
          >
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Nhân bản thành đề mới</span>
          </Button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        <div className="lg:col-span-5">
          <ExamConfigPanel
            config={config}
            onChange={handleConfigChange}
            classes={classes}
            disabled={isStatusLocked}
          />
        </div>

        <div className="lg:col-span-7 space-y-4">
          <DuplicateReportPanel
            report={duplicateReport}
            checking={checkingDuplicates}
            canEdit={!questionsLocked}
            ignoredIndices={ignoredDupIndices}
            onRemoveQuestion={handleRemoveQuestion}
            onRemoveAllDuplicates={handleRemoveDuplicateIndices}
            onFocusQuestion={(idx) => {
              setActiveTab('manual');
              setTimeout(() => {
                document
                  .getElementById(`exam-q-card-${idx}`)
                  ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
              }, 50);
            }}
            onKeepQuestion={(idx) =>
              setIgnoredDupIndices((prev) => new Set([...prev, idx]))
            }
          />

          <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-[#0F172A]">
                  Danh sách câu hỏi ({questions.length} câu • {Math.round(totalPoints * 100) / 100} điểm thô)
                </h2>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  loading={checkingDuplicates}
                  onClick={() => handleRunDuplicateCheck()}
                >
                  <ScanSearch className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Kiểm tra trùng lặp</span>
                </Button>
              </div>
              <div
                role="tablist"
                className="inline-flex flex-wrap shrink-0 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-0.5"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'manual'}
                  onClick={() => setActiveTab('manual')}
                  className={`whitespace-nowrap rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                    activeTab === 'manual'
                      ? 'bg-white text-[#0F172A] border border-[#E2E8F0]'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  Soạn thủ công
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'import'}
                  disabled={questionsLocked}
                  onClick={() => setActiveTab('import')}
                  className={`whitespace-nowrap rounded px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 ${
                    activeTab === 'import'
                      ? 'bg-white text-[#0F172A] border border-[#E2E8F0]'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  Import tài liệu / Văn bản
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'bank'}
                  disabled={questionsLocked}
                  onClick={() => setActiveTab('bank')}
                  className={`whitespace-nowrap rounded px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 ${
                    activeTab === 'bank'
                      ? 'bg-white text-[#0F172A] border border-[#E2E8F0]'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  Chọn từ Ngân hàng đề
                </button>
              </div>
            </CardHeader>

            <CardBody>
              {activeTab === 'manual' ? (
                <div className="space-y-4">
                  {questions.map((q, idx) => (
                    <QuestionCardEditor
                      key={q._id || idx}
                      question={q}
                      index={idx}
                      total={questions.length}
                      locked={questionsLocked}
                      duplicateMatch={dupMatchMap.get(idx) || null}
                      onChange={handleQuestionChange}
                      onMove={handleMoveQuestion}
                      onRemove={handleRemoveQuestion}
                    />
                  ))}

                  {!questionsLocked && (
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() =>
                          setQuestions((prev) => [...prev, createEmptyQuestion('mcq')])
                        }
                        className="flex-1 min-w-[180px]"
                      >
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        <span>Thêm câu hỏi</span>
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          setQuestions((prev) => [...prev, createEmptyQuestion('true_false')])
                        }
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Đúng/Sai 4 ý</span>
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          setQuestions((prev) => [...prev, createEmptyQuestion('short_answer')])
                        }
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Trả lời ngắn</span>
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          setQuestions((prev) => [...prev, createEmptyQuestion('essay')])
                        }
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Tự luận</span>
                      </Button>
                    </div>
                  )}
                </div>
              ) : activeTab === 'import' ? (
                <DocumentImportPanel
                  mode="exam"
                  subjects={bankMeta.subjects}
                  aiAvailable={bankMeta.aiAvailable}
                  defaultSubject={config.subject || 'Toán học'}
                  defaultGrade={config.grade || 'Lớp 12'}
                  onAppendToExam={handleAppendImported}
                  disabled={questionsLocked}
                />
              ) : (
                <QuestionBankPickerPanel
                  subjects={bankMeta.subjects}
                  onAppendQuestions={handleAppendImported}
                  disabled={questionsLocked}
                />
              )}
            </CardBody>
          </Card>
        </div>
      </div>
    </form>
  );
}
