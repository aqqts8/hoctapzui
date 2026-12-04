import { useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  FileUp,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { examApi } from '../../api/examApi';
import { questionBankApi } from '../../api/questionBankApi';
import { getApiErrorMessage } from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import {
  DEFAULT_SUBJECTS,
  DIFFICULTY_BADGE_CLASSES,
  DIFFICULTY_LABEL_MAP,
  DIFFICULTY_OPTIONS,
  triggerBlobDownload,
} from '../../utils/questionBankMeta';
import { Button } from '../common/Button';
import { ErrorBanner } from '../common/ErrorBanner';
import { MathText } from '../common/MathText';
import { DuplicateReportPanel } from './DuplicateReportPanel';
import { detectInternalDuplicates } from '../../utils/duplicateChecker';

const SAMPLE_MULTI_FORM_TEXT = `Câu 1: Giá trị cực đại của hàm số $y = x^3 - 3x + 2$ bằng bao nhiêu?
A. 0
*B. 4
C. 2
D. -1
Lời giải: $y' = 3x^2 - 3 = 0 \\Leftrightarrow x = \\pm 1$. Giá trị cực đại tại $x = -1$ là $y(-1) = 4$.

Câu 2: Công thức tính chu kỳ dao động nhỏ của con lắc đơn là gì?
a) $T = 2\\pi\\sqrt{\\frac{g}{l}}$    b) $T = 2\\pi\\sqrt{\\frac{l}{g}}$    c) $T = \\frac{1}{2\\pi}\\sqrt{\\frac{g}{l}}$    d) $T = 2\\pi\\frac{l}{g}$
Chọn B

Câu 3: Dung dịch $H_2SO_4$ loãng tác dụng được với kim loại nào sau đây?
(A) Cu
(B) Ag
(C) Zn
(D) Au

--- BẢNG ĐÁP ÁN ---
3. C`;

const ACCEPTED_EXTENSIONS = '.docx,.pdf,.xlsx,.csv,.txt,.md,.json';

function formatBytes(bytes) {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getQuestionIssues(q) {
  const issues = [];
  if (!String(q?.content || '').trim()) {
    issues.push('Thiếu nội dung câu hỏi');
  }
  const opts = Array.isArray(q?.options) ? q.options : [];
  if (opts.length < 2) {
    issues.push('Cần tối thiểu 2 lựa chọn');
  }
  const emptyOpts = opts.filter((o) => !String(o?.text || '').trim()).map((o) => o.key);
  if (emptyOpts.length > 0) {
    issues.push(`Thiếu đáp án ${emptyOpts.join(', ')}`);
  }
  const allowedKeys = opts.map((o) => o.key);
  if (!allowedKeys.includes(String(q?.correctAnswer || '').toUpperCase())) {
    issues.push('Chưa chọn đáp án đúng');
  }
  return issues;
}

function removeOptionAndReindex(question, optionKeyToRemove) {
  const currentOpts = Array.isArray(question?.options) ? question.options : [];
  if (currentOpts.length <= 2) return question;
  const remaining = currentOpts.filter((o) => o.key !== optionKeyToRemove);
  const letters = ['A', 'B', 'C', 'D'];
  let nextCorrect = '';
  const reindexed = remaining.map((o, idx) => {
    const newKey = letters[idx] || o.key;
    if (String(question.correctAnswer || '').toUpperCase() === o.key) {
      nextCorrect = newKey;
    }
    return { ...o, key: newKey };
  });
  return {
    ...question,
    options: reindexed,
    correctAnswer: nextCorrect,
  };
}

export function DocumentImportPanel({
  mode = 'bank', // 'bank' | 'exam'
  subjects = DEFAULT_SUBJECTS,
  aiAvailable = false,
  disabled = false,
  defaultSubject = 'Toán học',
  defaultGrade = 'Lớp 12',
  onSavedToBank,
  onAppendToExam,
}) {
  const toast = useToast();
  const fileInputRef = useRef(null);

  const [inputTab, setInputTab] = useState('file'); // 'file' | 'text'
  const [selectedFile, setSelectedFile] = useState(null);
  const [dragOver, setDragOver] = useState(false);
  const [rawText, setRawText] = useState('');
  const [parseMode, setParseMode] = useState('auto'); // 'auto' | 'rule' | 'ai'

  const [parsing, setParsing] = useState(false);
  const [savingAction, setSavingAction] = useState(''); // '' | 'bank' | 'both'
  const [apiError, setApiError] = useState('');

  const [questions, setQuestions] = useState([]);
  const [errors, setErrors] = useState([]);
  const [parseMeta, setParseMeta] = useState(null);
  const [editingIndex, setEditingIndex] = useState(-1);
  const [duplicateReport, setDuplicateReport] = useState(null);
  const [checkingDuplicates, setCheckingDuplicates] = useState(false);
  const [ignoredDupIndices, setIgnoredDupIndices] = useState(new Set());

  const [batchSubject, setBatchSubject] = useState(
    subjects.includes(defaultSubject) ? defaultSubject : subjects[0] || 'Toán học'
  );
  const [batchGrade, setBatchGrade] = useState(defaultGrade || 'Lớp 12');
  const [batchTopic, setBatchTopic] = useState('');
  const [batchDifficulty, setBatchDifficulty] = useState('thong_hieu');

  const effectiveSubject = batchSubject || defaultSubject || 'Toán học';

  const runDuplicateCheck = async (targetList, subjectOverride = effectiveSubject) => {
    if (!Array.isArray(targetList) || targetList.length === 0) {
      setDuplicateReport(null);
      return;
    }
    setCheckingDuplicates(true);
    try {
      const res = await examApi.checkDuplicates({
        questions: targetList,
        subject: subjectOverride,
      });
      setDuplicateReport(res?.report || null);
      setIgnoredDupIndices(new Set());
    } catch {
      const localMatches = detectInternalDuplicates(targetList);
      setDuplicateReport({
        totalQuestions: targetList.length,
        duplicateCount: localMatches.length,
        internalDuplicateCount: localMatches.length,
        bankDuplicateCount: 0,
        exactCount: localMatches.filter((m) => m.matchType === 'exact').length,
        highSimilarityCount: localMatches.filter((m) => m.matchType === 'similar').length,
        hasDuplicates: localMatches.length > 0,
        matches: localMatches,
      });
    } finally {
      setCheckingDuplicates(false);
    }
  };

  const mergeParsedResults = (data) => {
    const valid = (data?.questions || []).map((q) => ({ ...q, _needsReview: false }));
    const incomplete = (data?.incompleteQuestions || []).map((q) => ({
      content: q.content || '',
      options: ['A', 'B', 'C', 'D'].map((key) => {
        const found = (q.options || []).find((o) => o.key === key);
        return { key, text: found?.text || '' };
      }),
      correctAnswer: q.correctAnswer || '',
      explanation: q.explanation || '',
      subject: q.subject || '',
      grade: q.grade || '',
      topic: q.topic || '',
      difficulty: q.difficulty || '',
      _needsReview: true,
      _initialWarnings: q.warnings || [],
    }));
    const combined = [...valid, ...incomplete];
    const autoSubject =
      data?.detectedMeta?.subject ||
      combined.find((q) => q.subject)?.subject ||
      defaultSubject ||
      subjects[0] ||
      'Toán học';
    const autoGrade =
      data?.detectedMeta?.grade ||
      combined.find((q) => q.grade)?.grade ||
      defaultGrade ||
      'Lớp 12';
    const autoDifficulty =
      data?.detectedMeta?.difficulty ||
      combined.find((q) => q.difficulty)?.difficulty ||
      'thong_hieu';
    const autoTopic =
      data?.detectedMeta?.topic || combined.find((q) => q.topic)?.topic || '';

    setBatchSubject(autoSubject);
    setBatchGrade(autoGrade);
    setBatchDifficulty(autoDifficulty);
    setBatchTopic(autoTopic);

    setQuestions(combined);
    setErrors(data?.errors || []);
    setEditingIndex(incomplete.length > 0 ? valid.length : -1);
    runDuplicateCheck(combined, autoSubject);
  };

  const handleFileChosen = (file) => {
    if (!file) return;
    setSelectedFile(file);
    setApiError('');
  };

  const handleParseFile = async () => {
    if (!selectedFile) {
      setApiError('Vui lòng chọn tệp tài liệu (.docx, .pdf, .xlsx, .csv, .txt, .json).');
      return;
    }
    setApiError('');
    setParsing(true);
    setEditingIndex(-1);
    try {
      const data = await questionBankApi.parseDocument(selectedFile, parseMode);
      mergeParsedResults(data);
      setParseMeta({
        detectedForm: data?.detectedForm || 'Tài liệu',
        parserUsed: data?.parserUsed || 'rule-based',
        sourceType: data?.sourceType || 'docx',
        sourceFileName: data?.sourceFileName || selectedFile.name,
      });
    } catch (err) {
      setApiError(getApiErrorMessage(err, 'Không thể phân tích tài liệu đã tải lên.'));
    } finally {
      setParsing(false);
    }
  };

  const handleParseText = async () => {
    if (!rawText.trim()) {
      setApiError('Vui lòng dán nội dung câu hỏi trước khi phân tích.');
      return;
    }
    setApiError('');
    setParsing(true);
    setEditingIndex(-1);
    try {
      const data = await examApi.parseText(rawText);
      mergeParsedResults(data);
      setParseMeta({
        detectedForm: data?.detectedForm || 'Văn bản chuẩn trắc nghiệm THPT',
        parserUsed: 'rule-based',
        sourceType: 'text',
        sourceFileName: '',
      });
    } catch (err) {
      setApiError(getApiErrorMessage(err, 'Không thể phân tích văn bản câu hỏi.'));
    } finally {
      setParsing(false);
    }
  };

  const handleQuestionUpdate = (index, updated) => {
    setQuestions((prev) => prev.map((q, idx) => (idx === index ? updated : q)));
  };

  const handleRemoveQuestion = (index) => {
    const next = questions.filter((_, idx) => idx !== index);
    setQuestions(next);
    if (editingIndex === index) setEditingIndex(-1);
    runDuplicateCheck(next);
  };

  const handleRemoveDuplicateIndices = (indices) => {
    const removeSet = new Set(indices);
    const next = questions.filter((_, idx) => !removeSet.has(idx));
    setQuestions(next);
    setEditingIndex(-1);
    toast.success(`Đã xóa nhanh ${removeSet.size} câu bị trùng khỏi danh sách xem trước.`);
    runDuplicateCheck(next);
  };

  const buildNormalizedQuestions = () =>
    questions.map((q) => ({
      content: String(q.content || '').trim(),
      options: (q.options || []).map((o) => ({ key: o.key, text: String(o.text || '').trim() })),
      correctAnswer: q.correctAnswer,
      explanation: String(q.explanation || '').trim(),
      subject: q.subject || effectiveSubject,
      grade: q.grade || batchGrade,
      topic: q.topic || batchTopic.trim(),
      difficulty: q.difficulty || batchDifficulty,
    }));

  const incompleteCount = questions.filter((q) => getQuestionIssues(q).length > 0).length;

  const validatePreviewList = () => {
    if (questions.length === 0) return 'Chưa có câu hỏi hợp lệ để lưu.';
    for (let i = 0; i < questions.length; i += 1) {
      const issues = getQuestionIssues(questions[i]);
      if (issues.length > 0) {
        setEditingIndex(i);
        return `Câu ${i + 1}: ${issues.join(', ')}. Vui lòng bổ sung trực tiếp trên thẻ xem trước hoặc xóa câu lỗi.`;
      }
    }
    return '';
  };

  const resetForm = () => {
    setQuestions([]);
    setErrors([]);
    setParseMeta(null);
    setDuplicateReport(null);
    setIgnoredDupIndices(new Set());
    setEditingIndex(-1);
    setSelectedFile(null);
    setRawText('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSaveToBank = async (alsoAppendToExam = false) => {
    const errMsg = validatePreviewList();
    if (errMsg) {
      setApiError(errMsg);
      return;
    }
    setApiError('');
    setSavingAction(alsoAppendToExam ? 'both' : 'bank');

    try {
      const normalized = buildNormalizedQuestions();
      const res = await questionBankApi.bulkCreate({
        questions: normalized,
        subject: effectiveSubject,
        grade: batchGrade,
        topic: batchTopic.trim(),
        difficulty: batchDifficulty,
        sourceType: parseMeta?.sourceType || 'text',
        sourceFileName: parseMeta?.sourceFileName || '',
      });

      toast.success(
        res?.message || `Đã lưu ${normalized.length} câu hỏi vào Đề của tôi.`
      );

      if (alsoAppendToExam && onAppendToExam) {
        onAppendToExam(normalized, {
          subject: effectiveSubject,
          grade: batchGrade,
          difficulty: batchDifficulty,
          topic: batchTopic.trim(),
        });
      }
      if (onSavedToBank) {
        onSavedToBank(res?.questions || normalized);
      }
      resetForm();
    } catch (err) {
      setApiError(getApiErrorMessage(err, 'Không thể lưu câu hỏi vào ngân hàng.'));
    } finally {
      setSavingAction('');
    }
  };

  const handleAppendOnly = () => {
    const errMsg = validatePreviewList();
    if (errMsg) {
      setApiError(errMsg);
      return;
    }
    if (onAppendToExam) {
      onAppendToExam(buildNormalizedQuestions(), {
        subject: effectiveSubject,
        grade: batchGrade,
        difficulty: batchDifficulty,
        topic: batchTopic.trim(),
      });
      resetForm();
    }
  };

  const handleDownloadTemplate = async (type) => {
    try {
      if (type === 'excel') {
        const res = await questionBankApi.downloadExcelTemplate();
        triggerBlobDownload(res.data, 'mau-ngan-hang-cau-hoi-thpt.xlsx');
      } else if (type === 'json') {
        const res = await questionBankApi.downloadJsonTemplate();
        triggerBlobDownload(res.data, 'mau-import-thpt.json');
      } else {
        const res = await questionBankApi.downloadTextTemplate();
        triggerBlobDownload(res.data, 'mau-import-thpt.txt');
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể tải tệp mẫu.'));
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs leading-relaxed text-[#475569]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-semibold text-[#0F172A]">
            Nhập đề thông minh đa định dạng (chuẩn THPT & công thức KaTeX)
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleDownloadTemplate('excel')}
              className="inline-flex items-center gap-1 font-medium text-[#1E6BF1] hover:underline"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Mẫu Excel</span>
            </button>
            <span className="text-[#CBD5E1]">|</span>
            <button
              type="button"
              onClick={() => handleDownloadTemplate('text')}
              className="inline-flex items-center gap-1 font-medium text-[#1E6BF1] hover:underline"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Mẫu TXT</span>
            </button>
            <span className="text-[#CBD5E1]">|</span>
            <button
              type="button"
              onClick={() => handleDownloadTemplate('json')}
              className="inline-flex items-center gap-1 font-medium text-[#1E6BF1] hover:underline"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Mẫu JSON</span>
            </button>
          </div>
        </div>
        <ul className="mt-1.5 grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-2 list-disc pl-4">
          <li>
            File hỗ trợ: <code>.docx</code>, <code>.pdf</code>, <code>.xlsx</code>,{' '}
            <code>.csv</code>, <code>.txt</code>, <code>.json</code>
          </li>
          <li>
            Nhận diện <code>*A.</code>, <code>Đáp án: A</code>, <code>Chọn C</code> hoặc{' '}
            <strong>Bảng đáp án cuối đề</strong>
          </li>
          <li>
            Word (<code>.docx</code>): bắt đáp án <strong>in đậm / gạch chân / tô màu</strong> và
            tách <code>Lời giải:</code>
          </li>
          <li>
            Hỗ trợ chữ hoa/thường (<code>a.</code>, <code>a)</code>), đáp án ngang và công thức{' '}
            <code>$...$</code>
          </li>
        </ul>
      </div>

      {/* Input method switch */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          className="inline-flex rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-0.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={inputTab === 'file'}
            onClick={() => setInputTab('file')}
            className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors ${
              inputTab === 'file'
                ? 'bg-white text-[#0F172A] border border-[#E2E8F0]'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Tải tệp tài liệu</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={inputTab === 'text'}
            onClick={() => setInputTab('text')}
            className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors ${
              inputTab === 'text'
                ? 'bg-white text-[#0F172A] border border-[#E2E8F0]'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Dán văn bản</span>
          </button>
        </div>

        {inputTab === 'file' && (
          <div className="flex items-center gap-2 text-xs">
            <label htmlFor="parse-mode-select" className="text-[#475569] font-medium">
              Bộ phân tích:
            </label>
            <select
              id="parse-mode-select"
              value={parseMode}
              onChange={(e) => setParseMode(e.target.value)}
              disabled={disabled || parsing}
              className="h-8 rounded-md border border-[#E2E8F0] bg-white px-2.5 text-xs text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
            >
              <option value="auto">
                Tự động đa form {aiAvailable ? '(+ AI fallback)' : ''}
              </option>
              <option value="rule">Chỉ dùng quy tắc (Offline)</option>
              <option value="ai" disabled={!aiAvailable}>
                AI thông minh {!aiAvailable ? '(chưa cấu hình API key)' : ''}
              </option>
            </select>
          </div>
        )}
      </div>

      <ErrorBanner message={apiError} />

      {inputTab === 'file' ? (
        <div className="space-y-3">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              if (!disabled) setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              if (disabled) return;
              const dropped = e.dataTransfer.files?.[0];
              if (dropped) handleFileChosen(dropped);
            }}
            onClick={() => !disabled && fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if ((e.key === 'Enter' || e.key === ' ') && !disabled) {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={`cursor-pointer rounded-lg border-2 border-dashed p-6 text-center transition-colors ${
              dragOver
                ? 'border-[#1E6BF1] bg-[#EEF4FF]/70'
                : 'border-[#CBD5E1] bg-white hover:border-[#1E6BF1] hover:bg-slate-50/70'
            } ${disabled ? 'cursor-not-allowed opacity-60' : ''}`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept={ACCEPTED_EXTENSIONS}
              disabled={disabled}
              onChange={(e) => handleFileChosen(e.target.files?.[0])}
              className="hidden"
            />
            <UploadCloud className="mx-auto h-8 w-8 text-[#1E6BF1]" aria-hidden="true" />
            {selectedFile ? (
              <div className="mt-2">
                <p className="text-sm font-semibold text-[#0F172A]">{selectedFile.name}</p>
                <p className="mt-0.5 text-xs text-[#64748B]">
                  {formatBytes(selectedFile.size)} • Nhấn để chọn tệp khác
                </p>
              </div>
            ) : (
              <div className="mt-2">
                <p className="text-sm font-medium text-[#0F172A]">
                  Kéo thả tài liệu vào đây hoặc <span className="text-[#1E6BF1]">chọn từ máy</span>
                </p>
                <p className="mt-1 text-xs text-[#64748B]">
                  Hỗ trợ Word (.docx), PDF (.pdf), Excel (.xlsx), CSV (.csv), JSON (.json), Text (.txt) — tối đa 10MB
                </p>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={handleParseFile} loading={parsing} disabled={disabled || !selectedFile}>
              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
              <span>Phân tích tài liệu</span>
            </Button>
            {selectedFile && (
              <Button
                variant="secondary"
                disabled={parsing}
                onClick={() => {
                  setSelectedFile(null);
                  if (fileInputRef.current) fileInputRef.current.value = '';
                }}
              >
                Bỏ chọn tệp
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <label htmlFor="doc-import-textarea" className="text-sm font-medium text-[#0F172A]">
              Dán nội dung đề thi THPT
            </label>
            <button
              type="button"
              disabled={disabled}
              onClick={() => setRawText(SAMPLE_MULTI_FORM_TEXT)}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#1E6BF1] hover:underline disabled:opacity-50"
            >
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Chèn đề mẫu Toán - Lý - Hóa</span>
            </button>
          </div>
          <textarea
            id="doc-import-textarea"
            rows={8}
            disabled={disabled}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder="Dán danh sách câu hỏi từ Word, PDF hoặc văn bản tại đây..."
            className="w-full rounded-md border border-[#E2E8F0] bg-white p-3 font-mono text-xs leading-relaxed text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none disabled:bg-[#F8FAFC]"
          />
          <Button onClick={handleParseText} loading={parsing} disabled={disabled}>
            Phân tích văn bản
          </Button>
        </div>
      )}

      {/* Preview & Batch Metadata */}
      {parseMeta && (
        <div className="space-y-4 border-t border-[#E2E8F0] pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#C7DBFF] bg-[#EEF4FF] px-3 py-2 text-xs text-[#1E40AF]">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                <strong>Định dạng nhận diện:</strong> {parseMeta.detectedForm}
                {questions.length > 0 ? ` (${effectiveSubject} • ${batchGrade})` : ''}
              </span>
            </div>
            <span className="font-semibold">
              {questions.length - incompleteCount} câu hoàn chỉnh
              {incompleteCount > 0 ? ` • ${incompleteCount} câu cần bổ sung` : ''}
            </span>
          </div>

          {incompleteCount > 0 && (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" aria-hidden="true" />
              <span>
                Có <strong>{incompleteCount} câu hỏi</strong> bị thiếu lựa chọn hoặc chưa nhận diện
                được đáp án đúng (đánh dấu viền vàng/đỏ bên dưới). Bạn có thể bấm chọn đáp án hoặc
                sửa trực tiếp ngay trước khi lưu đề.
              </span>
            </div>
          )}

          {errors.length > 0 && questions.length === 0 && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 p-3.5 text-sm text-[#DC2626]"
            >
              <div className="mb-1.5 flex items-center gap-2 font-semibold">
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Không tách được câu hỏi hợp lệ ({errors.length} lỗi):</span>
              </div>
              <ul className="max-h-40 overflow-y-auto list-disc space-y-1 pl-5 text-xs">
                {errors.map((errItem, idx) => (
                  <li key={idx}>
                    {typeof errItem === 'string'
                      ? errItem
                      : errItem.message || `Khối ${errItem.blockIndex ?? idx + 1}: Không hợp lệ`}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {questions.length > 0 && (
            <>
              {/* Duplicate Detection Report */}
              <DuplicateReportPanel
                report={duplicateReport}
                checking={checkingDuplicates}
                canEdit
                ignoredIndices={ignoredDupIndices}
                onRemoveQuestion={handleRemoveQuestion}
                onRemoveAllDuplicates={handleRemoveDuplicateIndices}
                onFocusQuestion={(idx) => setEditingIndex(idx)}
                onKeepQuestion={(idx) =>
                  setIgnoredDupIndices((prev) => new Set([...prev, idx]))
                }
              />

              {/* Preview cards with inline completion / quick edit */}
              <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
                {questions.map((q, idx) => {
                  const issues = getQuestionIssues(q);
                  const dupMatch = !ignoredDupIndices.has(idx)
                    ? (duplicateReport?.matches || []).find((m) => m.questionIndex === idx)
                    : null;
                  const hasMissingOptions =
                    (q.options || []).length < 2 ||
                    (q.options || []).some((o) => !String(o.text || '').trim());
                  const allowedKeys = (q.options || []).map((o) => o.key);
                  const hasMissingAnswer = !allowedKeys.includes(
                    String(q.correctAnswer || '').toUpperCase()
                  );
                  const isEditing = editingIndex === idx || hasMissingOptions;
                  const diffKey = q.difficulty || batchDifficulty;

                  const cardBorderClass =
                    hasMissingOptions || !String(q.content || '').trim() || dupMatch?.matchType === 'exact'
                      ? 'border-red-300 bg-red-50/30'
                      : hasMissingAnswer || dupMatch
                        ? 'border-amber-300 bg-amber-50/40'
                        : 'border-[#E2E8F0] bg-white';

                  return (
                    <div key={idx} className={`rounded-lg border p-3.5 text-sm ${cardBorderClass}`}>
                      <div className="mb-2 flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-[#0F172A]">Câu {idx + 1}</span>
                          <span
                            className={`rounded border px-1.5 py-0.5 text-[11px] font-medium ${
                              DIFFICULTY_BADGE_CLASSES[diffKey] || DIFFICULTY_BADGE_CLASSES.thong_hieu
                            }`}
                          >
                            {DIFFICULTY_LABEL_MAP[diffKey] || 'Thông hiểu'}
                          </span>
                          {dupMatch && (
                            <span
                              className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium ${
                                dupMatch.matchType === 'exact'
                                  ? 'border-red-200 bg-red-100 text-[#DC2626]'
                                  : 'border-amber-300 bg-amber-100 text-amber-900'
                              }`}
                            >
                              {dupMatch.matchType === 'exact'
                                ? 'Trùng 100%'
                                : `Tương đồng ${dupMatch.similarityPercent}%`}
                            </span>
                          )}
                          {issues.length > 0 && (
                            <span className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-900">
                              <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                              {issues.join(' • ')}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => setEditingIndex(editingIndex === idx ? -1 : idx)}
                            className="rounded border border-[#E2E8F0] bg-white px-2 py-1 text-xs font-medium text-[#475569] hover:bg-slate-50"
                          >
                            <Pencil className="inline h-3 w-3 mr-1" aria-hidden="true" />
                            {editingIndex === idx ? 'Xong' : 'Sửa nhanh'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveQuestion(idx)}
                            aria-label={`Bỏ câu ${idx + 1}`}
                            className="rounded border border-red-200 bg-white p-1 text-[#DC2626] hover:bg-red-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>

                      {isEditing ? (
                        <div className="space-y-2.5 pt-1">
                          <textarea
                            rows={2}
                            value={q.content}
                            onChange={(e) =>
                              handleQuestionUpdate(idx, { ...q, content: e.target.value })
                            }
                            placeholder="Nhập nội dung câu hỏi..."
                            className="w-full rounded-md border border-[#E2E8F0] bg-white p-2 text-xs text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
                          />
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            {q.options.map((opt) => (
                              <div
                                key={opt.key}
                                className={`flex items-center gap-1.5 rounded border px-2 py-1 bg-white ${
                                  q.correctAnswer === opt.key
                                    ? 'border-[#16A34A] bg-green-50/60'
                                    : !opt.text.trim()
                                      ? 'border-red-300'
                                      : 'border-[#E2E8F0]'
                                }`}
                              >
                                <input
                                  type="radio"
                                  name={`preview-ans-${idx}`}
                                  checked={q.correctAnswer === opt.key}
                                  onChange={() =>
                                    handleQuestionUpdate(idx, { ...q, correctAnswer: opt.key })
                                  }
                                  className="accent-[#16A34A]"
                                />
                                <span className="text-xs font-semibold">{opt.key}.</span>
                                <input
                                  type="text"
                                  value={opt.text}
                                  placeholder={`Nhập đáp án ${opt.key}...`}
                                  onChange={(e) => {
                                    const nextOpts = q.options.map((o) =>
                                      o.key === opt.key ? { ...o, text: e.target.value } : o
                                    );
                                    handleQuestionUpdate(idx, { ...q, options: nextOpts });
                                  }}
                                  className="w-full min-w-0 bg-transparent text-xs focus:outline-none"
                                />
                                {q.options.length > 2 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleQuestionUpdate(idx, removeOptionAndReindex(q, opt.key))
                                    }
                                    title={`Xóa đáp án ${opt.key}`}
                                    aria-label={`Xóa lựa chọn ${opt.key} câu ${idx + 1}`}
                                    className="shrink-0 rounded p-0.5 text-[#64748B] hover:bg-red-50 hover:text-[#DC2626]"
                                  >
                                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            <input
                              type="text"
                              value={q.explanation || ''}
                              onChange={(e) =>
                                handleQuestionUpdate(idx, { ...q, explanation: e.target.value })
                              }
                              placeholder="Lời giải chi tiết..."
                              className="h-8 rounded-md border border-[#E2E8F0] bg-white px-2.5 text-xs focus:border-[#1E6BF1] focus:outline-none"
                            />
                            <select
                              value={diffKey}
                              onChange={(e) =>
                                handleQuestionUpdate(idx, { ...q, difficulty: e.target.value })
                              }
                              className="h-8 rounded-md border border-[#E2E8F0] bg-white px-2 text-xs focus:border-[#1E6BF1] focus:outline-none"
                            >
                              {DIFFICULTY_OPTIONS.map((d) => (
                                <option key={d.value} value={d.value}>
                                  {d.label}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      ) : (
                        <>
                          <p className="font-medium text-[#0F172A] whitespace-pre-line">
                            <MathText text={q.content} />
                          </p>
                          <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                            {q.options.map((opt) => {
                              const isCorrect = q.correctAnswer === opt.key;
                              return (
                                <button
                                  key={opt.key}
                                  type="button"
                                  title={
                                    hasMissingAnswer
                                      ? `Nhấn để chọn ${opt.key} làm đáp án đúng`
                                      : undefined
                                  }
                                  onClick={() => {
                                    if (hasMissingAnswer) {
                                      handleQuestionUpdate(idx, { ...q, correctAnswer: opt.key });
                                    }
                                  }}
                                  className={`flex items-center gap-2 rounded border px-2.5 py-1.5 text-left text-xs transition-colors ${
                                    isCorrect
                                      ? 'border-[#16A34A] bg-green-50 text-[#16A34A] font-medium'
                                      : hasMissingAnswer
                                        ? 'border-amber-300 bg-white text-[#0F172A] hover:border-[#16A34A] hover:bg-green-50/50 cursor-pointer'
                                        : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] cursor-default'
                                  }`}
                                >
                                  {isCorrect && <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />}
                                  <span>
                                    <strong>{opt.key}.</strong> <MathText text={opt.text} />
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                          {q.explanation && (
                            <p className="mt-1.5 text-xs text-[#475569]">
                              <strong>Lời giải:</strong> <MathText text={q.explanation} />
                            </p>
                          )}
                        </>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Action buttons */}
              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#E2E8F0] pt-3">
                {mode === 'exam' ? (
                  <>
                    <Button
                      variant="secondary"
                      onClick={() => handleSaveToBank(false)}
                      loading={savingAction === 'bank'}
                      disabled={disabled || Boolean(savingAction)}
                    >
                      Chỉ lưu vào Ngân hàng ({questions.length} câu)
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={handleAppendOnly}
                      disabled={disabled || Boolean(savingAction)}
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      <span>Chỉ thêm vào đề ({questions.length} câu)</span>
                    </Button>
                    <Button
                      onClick={() => handleSaveToBank(true)}
                      loading={savingAction === 'both'}
                      disabled={disabled || Boolean(savingAction)}
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      <span>Lưu Ngân hàng & Thêm vào đề ({questions.length} câu)</span>
                    </Button>
                  </>
                ) : (
                  <Button
                    onClick={() => handleSaveToBank(false)}
                    loading={savingAction === 'bank'}
                    disabled={disabled || Boolean(savingAction)}
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>Lưu {questions.length} câu vào Đề của tôi</span>
                  </Button>
                )}
              </div>
            </>
          )}

          {questions.length === 0 && errors.length === 0 && (
            <p className="text-sm text-[#475569]">
              Không tìm thấy câu hỏi nào trong tài liệu. Hãy kiểm tra lại định dạng hoặc thử tải tệp mẫu.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
