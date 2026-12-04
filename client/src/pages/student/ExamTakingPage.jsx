import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  Clock,
  Flag,
  Globe,
  ImagePlus,
  Maximize2,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { attemptApi } from '../../api/attemptApi';
import { examApi } from '../../api/examApi';
import { uploadApi } from '../../api/uploadApi';
import { getApiErrorMessage, saveGuestAttemptSession } from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { formatCountdown, formatTimeOnly } from '../../utils/format';
import { Button } from '../../components/common/Button';
import { ErrorBanner } from '../../components/common/ErrorBanner';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { MathText } from '../../components/common/MathText';
import { QuestionMediaBox } from '../../components/common/QuestionMediaBox';
import { ExamNavigatorSidebar } from '../../components/student/ExamNavigatorSidebar';
import { ExamSubmitModal } from '../../components/student/ExamSubmitModal';
import { TabWarningModal } from '../../components/student/TabWarningModal';
import { getHomeRouteForRole } from '../../components/layout/ProtectedRoute';

const getDraftKey = (attemptId) => `exam_draft_${attemptId}`;
const GUEST_PROFILE_KEY = 'thpt_guest_profile';

function readSavedGuestProfile() {
  try {
    const raw = localStorage.getItem(GUEST_PROFILE_KEY);
    if (!raw) return { fullName: '', className: '', school: '' };
    const parsed = JSON.parse(raw);
    return {
      fullName: String(parsed?.fullName || ''),
      className: String(parsed?.className || ''),
      school: String(parsed?.school || ''),
    };
  } catch {
    return { fullName: '', className: '', school: '' };
  }
}

function saveGuestProfileLocally(profile) {
  try {
    localStorage.setItem(GUEST_PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota
  }
}

const QUESTION_TYPE_LABELS = {
  mcq: 'Trắc nghiệm 4 chọn',
  true_false: 'Đúng/Sai 4 ý (THPT 2025)',
  short_answer: 'Trả lời ngắn',
  essay: 'Tự luận',
};

function readDraft(attemptId) {
  try {
    const raw = localStorage.getItem(getDraftKey(attemptId));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeDraft(attemptId, payload) {
  try {
    localStorage.setItem(getDraftKey(attemptId), JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

function removeDraft(attemptId) {
  try {
    localStorage.removeItem(getDraftKey(attemptId));
  } catch {
    // Ignore storage errors
  }
}

function isEditableElement(target) {
  const tag = target?.tagName?.toUpperCase();
  return tag === 'INPUT' || tag === 'TEXTAREA';
}

function isQuestionAnswered(question, answer) {
  if (!answer) return false;
  const qType = question?.questionType || 'mcq';
  if (qType === 'true_false') {
    return (
      typeof answer === 'object' &&
      ['a', 'b', 'c', 'd'].some((k) => typeof answer[k] === 'boolean')
    );
  }
  if (qType === 'short_answer') {
    return typeof answer === 'string' && answer.trim().length > 0;
  }
  if (qType === 'essay') {
    return (
      typeof answer === 'object' &&
      (String(answer.text || '').trim().length > 0 ||
        String(answer.imageUrl || '').trim().length > 0)
    );
  }
  return typeof answer === 'string' && answer.trim().length > 0;
}

function cleanAnswersMap(questionsList, rawAnswers) {
  const byId = new Map((questionsList || []).map((q) => [String(q._id), q]));
  const cleaned = {};
  for (const [qId, val] of Object.entries(rawAnswers || {})) {
    const q = byId.get(String(qId));
    if (q) {
      if (isQuestionAnswered(q, val)) {
        cleaned[qId] = val;
      }
    } else if (val !== null && val !== undefined && val !== '') {
      cleaned[qId] = val;
    }
  }
  return cleaned;
}

export function ExamTakingPage() {
  const { id: examId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const { isAuthenticated, initializing: authInitializing, user } = useAuth();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [publicExamMeta, setPublicExamMeta] = useState(null);
  const [needsGuestForm, setNeedsGuestForm] = useState(false);
  const [guestForm, setGuestForm] = useState(() => readSavedGuestProfile());
  const [guestFormError, setGuestFormError] = useState('');
  const [startingGuest, setStartingGuest] = useState(false);

  const [attempt, setAttempt] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);

  const [answers, setAnswers] = useState({});
  const [flaggedQuestions, setFlaggedQuestions] = useState([]);
  const [remainingMs, setRemainingMs] = useState(null);
  const [saveStatus, setSaveStatus] = useState('');
  const [tabSwitchCount, setTabSwitchCount] = useState(0);
  const [uploadingEssayId, setUploadingEssayId] = useState('');

  const [submitModalOpen, setSubmitModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [tabWarningOpen, setTabWarningOpen] = useState(false);
  const [awaitingFullscreen, setAwaitingFullscreen] = useState(false);

  const answersRef = useRef({});
  const flaggedRef = useRef([]);
  const attemptRef = useRef(null);
  const saveTimerRef = useRef(null);
  const serverOffsetRef = useRef(0);
  const deadlineRef = useRef(0);
  const lastSyncedAtRef = useRef(0);
  const lastTabEventRef = useRef(0);
  const submittingRef = useRef(false);
  const completedRef = useRef(false);
  const filePickerActiveRef = useRef(false);
  const filePickerTimerRef = useRef(null);
  const essayFileInputsRef = useRef({});
  const questionRefs = useRef({});
  const toastRef = useRef(toast);
  const navigateRef = useRef(navigate);
  const locationRef = useRef(location);
  const authRef = useRef({ isAuthenticated, user });

  useEffect(() => {
    locationRef.current = location;
  }, [location]);

  useEffect(() => {
    authRef.current = { isAuthenticated, user };
  }, [isAuthenticated, user]);

  useEffect(() => {
    toastRef.current = toast;
  }, [toast]);

  useEffect(() => {
    navigateRef.current = navigate;
  }, [navigate]);

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  useEffect(() => {
    flaggedRef.current = flaggedQuestions;
  }, [flaggedQuestions]);

  const clearFilePickerGuard = useCallback((delayMs = 400) => {
    if (filePickerTimerRef.current) clearTimeout(filePickerTimerRef.current);
    filePickerTimerRef.current = setTimeout(() => {
      filePickerActiveRef.current = false;
    }, delayMs);
  }, []);

  const getResultRoute = useCallback((attemptId, isGuestAttempt = false) => {
    const usePublicResult = Boolean(
      isGuestAttempt || attemptRef.current?.isGuest || !authRef.current?.isAuthenticated
    );
    return usePublicResult
      ? `/attempts/${attemptId}/result`
      : `/student/attempts/${attemptId}/result`;
  }, []);

  const finishAndRedirect = useCallback(
    (attemptId, message, type = 'info') => {
      if (completedRef.current) return;
      completedRef.current = true;
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      if (filePickerTimerRef.current) clearTimeout(filePickerTimerRef.current);
      removeDraft(attemptId);
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
      if (message) {
        if (type === 'error') toastRef.current.error(message);
        else if (type === 'success') toastRef.current.success(message);
        else toastRef.current.info(message);
      }
      navigateRef.current(getResultRoute(attemptId), { replace: true });
    },
    [getResultRoute]
  );

  const syncProgressNow = useCallback(
    async (attemptId, nextAnswers, nextFlagged) => {
      if (!attemptId || completedRef.current) return;
      setSaveStatus('Đang lưu...');
      try {
        const res = await attemptApi.saveProgress(attemptId, {
          answers: nextAnswers,
          flaggedQuestions: nextFlagged,
        });
        const now = Date.now();
        lastSyncedAtRef.current = now;
        writeDraft(attemptId, {
          answers: nextAnswers,
          flaggedQuestions: nextFlagged,
          updatedAt: now,
          syncedAt: now,
        });
        setSaveStatus(`Đã lưu lúc ${formatTimeOnly(res?.savedAt || new Date())}`);
      } catch (err) {
        if (err?.response?.status === 409 && err?.response?.data?.autoSubmitted) {
          finishAndRedirect(
            attemptId,
            'Hết thời gian làm bài. Hệ thống đã tự động nộp bài.',
            'info'
          );
          return;
        }
        setSaveStatus('Lưu tạm trên máy');
      }
    },
    [finishAndRedirect]
  );

  const hydrateAttemptPayload = useCallback(
    (data) => {
      const att = data?.attempt;
      const qs = data?.questions || [];
      if (!att) {
        setLoadError('Không thể khởi tạo phiên làm bài.');
        return;
      }

      if (data?.guestToken) {
        saveGuestAttemptSession({
          examId,
          attemptId: att._id,
          guestToken: data.guestToken,
        });
      }

      if (att.status && att.status !== 'in_progress') {
        removeDraft(att._id);
        navigateRef.current(getResultRoute(att._id, Boolean(att.isGuest)), { replace: true });
        return;
      }

      attemptRef.current = att;
      setAttempt(att);
      setQuestions(qs);
      setTabSwitchCount(att.tabSwitchCount || 0);
      if (
        att.requireFullscreen !== false &&
        document.documentElement?.requestFullscreen &&
        !document.fullscreenElement
      ) {
        setAwaitingFullscreen(true);
      }

      const serverNowMs = att.serverNow ? new Date(att.serverNow).getTime() : Date.now();
      const deadlineMs = new Date(att.effectiveDeadline).getTime();
      serverOffsetRef.current = serverNowMs - Date.now();
      deadlineRef.current = deadlineMs;
      setRemainingMs(Math.max(0, deadlineMs - serverNowMs));

      const serverAnswers = cleanAnswersMap(qs, att.answers || {});
      const serverFlagged = att.flaggedQuestions || [];
      const localDraft = readDraft(att._id);

      if (localDraft && localDraft.updatedAt > (localDraft.syncedAt || 0)) {
        const mergedAnswers = cleanAnswersMap(qs, {
          ...serverAnswers,
          ...(localDraft.answers || {}),
        });
        const mergedFlagged = Array.isArray(localDraft.flaggedQuestions)
          ? localDraft.flaggedQuestions
          : serverFlagged;
        setAnswers(mergedAnswers);
        setFlaggedQuestions(mergedFlagged);
        answersRef.current = mergedAnswers;
        flaggedRef.current = mergedFlagged;
        syncProgressNow(att._id, mergedAnswers, mergedFlagged);
      } else {
        const now = Date.now();
        lastSyncedAtRef.current = now;
        setAnswers(serverAnswers);
        setFlaggedQuestions(serverFlagged);
        answersRef.current = serverAnswers;
        flaggedRef.current = serverFlagged;
        writeDraft(att._id, {
          answers: serverAnswers,
          flaggedQuestions: serverFlagged,
          updatedAt: now,
          syncedAt: now,
        });
        setSaveStatus('Đã đồng bộ');
      }
    },
    [examId, getResultRoute, syncProgressNow]
  );

  useEffect(() => {
    if (authInitializing) return undefined;
    let mounted = true;

    async function initExam() {
      completedRef.current = false;
      submittingRef.current = false;
      setLoading(true);
      setLoadError('');
      setNeedsGuestForm(false);
      setPublicExamMeta(null);

      try {
        if (isAuthenticated && user) {
          if (user.role !== 'student') {
            if (mounted) {
              setLoadError(
                'Tài khoản Giáo viên/Quản trị không thể vào làm bài trực tiếp. Vui lòng đăng xuất hoặc mở bằng tab ẩn danh nếu bạn muốn thử làm bài công khai.'
              );
            }
            return;
          }
          const data = await attemptApi.startExam(examId);
          if (!mounted) return;
          hydrateAttemptPayload(data);
          return;
        }

        // Unauthenticated visitor: check whether this exam is public before demanding login
        const infoRes = await examApi.getPublicInfo(examId);
        if (!mounted) return;
        if (infoRes?.hasActiveGuestAttempt) {
          const data = await attemptApi.startExam(examId);
          if (!mounted) return;
          hydrateAttemptPayload(data);
          return;
        }
        setPublicExamMeta(infoRes?.exam || null);
        setNeedsGuestForm(true);
      } catch (err) {
        if (!mounted) return;
        if (!isAuthenticated && err?.response?.status === 401) {
          navigateRef.current('/login', {
            replace: true,
            state: { from: locationRef.current },
          });
          return;
        }
        setLoadError(getApiErrorMessage(err, 'Không thể bắt đầu làm bài kiểm tra.'));
      } finally {
        if (mounted) setLoading(false);
      }
    }

    initExam();
    return () => {
      mounted = false;
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      if (filePickerTimerRef.current) clearTimeout(filePickerTimerRef.current);
    };
  }, [authInitializing, examId, hydrateAttemptPayload, isAuthenticated, user]);

  const handleGuestStartSubmit = async (e) => {
    e.preventDefault();
    const fullName = guestForm.fullName.trim();
    const className = guestForm.className.trim();
    const school = guestForm.school.trim();

    if (fullName.length < 2) {
      setGuestFormError('Vui lòng nhập họ và tên (tối thiểu 2 ký tự).');
      return;
    }
    if (!className) {
      setGuestFormError('Vui lòng nhập tên lớp học của bạn.');
      return;
    }
    if (school.length < 2) {
      setGuestFormError('Vui lòng nhập tên trường học (tối thiểu 2 ký tự).');
      return;
    }

    setGuestFormError('');
    setStartingGuest(true);
    try {
      const cleanProfile = { fullName, className, school };
      saveGuestProfileLocally(cleanProfile);
      const data = await attemptApi.startExam(examId, { guestInfo: cleanProfile });
      setNeedsGuestForm(false);
      hydrateAttemptPayload(data);
    } catch (err) {
      setGuestFormError(getApiErrorMessage(err, 'Không thể bắt đầu làm bài kiểm tra.'));
    } finally {
      setStartingGuest(false);
    }
  };

  const scheduleAutosave = useCallback(
    (nextAnswers, nextFlagged) => {
      const attId = attemptRef.current?._id;
      if (!attId || completedRef.current) return;

      writeDraft(attId, {
        answers: nextAnswers,
        flaggedQuestions: nextFlagged,
        updatedAt: Date.now(),
        syncedAt: lastSyncedAtRef.current,
      });

      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(() => {
        syncProgressNow(attId, nextAnswers, nextFlagged);
      }, 600);
    },
    [syncProgressNow]
  );

  const handleSubmitExam = useCallback(
    async ({ isTimeout = false } = {}) => {
      const att = attemptRef.current;
      if (!att || submittingRef.current || completedRef.current) return;

      submittingRef.current = true;
      setSubmitting(true);
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);

      try {
        const res = await attemptApi.submit(att._id, {
          answers: answersRef.current,
          flaggedQuestions: flaggedRef.current,
        });
        const submittedId = res?.attempt?._id || att._id;
        finishAndRedirect(
          submittedId,
          isTimeout ? 'Hết thời gian làm bài. Hệ thống đã tự động nộp bài.' : 'Nộp bài thành công.',
          isTimeout ? 'info' : 'success'
        );
      } catch (err) {
        if (err?.response?.data?.attempt?._id) {
          finishAndRedirect(
            err.response.data.attempt._id,
            'Bài thi đã được nộp.',
            'info'
          );
          return;
        }
        toastRef.current.error(getApiErrorMessage(err, 'Không thể nộp bài, vui lòng thử lại.'));
        submittingRef.current = false;
        setSubmitting(false);
      }
    },
    [finishAndRedirect]
  );

  const attemptId = attempt?._id;
  const attemptStatus = attempt?.status;

  // Server-synced countdown timer
  useEffect(() => {
    if (!attemptId || attemptStatus !== 'in_progress') return undefined;

    const interval = setInterval(() => {
      if (completedRef.current) return;
      const estimatedNow = Date.now() + serverOffsetRef.current;
      const nextRemaining = Math.max(0, deadlineRef.current - estimatedNow);
      setRemainingMs(nextRemaining);
      if (nextRemaining <= 0) {
        clearInterval(interval);
        handleSubmitExam({ isTimeout: true });
      }
    }, 500);

    return () => clearInterval(interval);
  }, [attemptId, attemptStatus, handleSubmitExam]);

  // Anti-cheat: tab switch / window blur / fullscreen exit + blocked dev shortcuts
  useEffect(() => {
    if (!attemptId || attemptStatus !== 'in_progress' || awaitingFullscreen) return undefined;

    const triggerTabSwitch = async (reason) => {
      if (completedRef.current || submittingRef.current) return;
      const now = Date.now();
      if (now - lastTabEventRef.current < 1500) return;
      lastTabEventRef.current = now;

      try {
        const res = await attemptApi.logTabSwitch(attemptId, reason);
        if (typeof res?.tabSwitchCount === 'number') {
          setTabSwitchCount(res.tabSwitchCount);
        }
        if (res?.autoSubmitted) {
          finishAndRedirect(
            res?.attempt?._id || attemptId,
            'Bạn đã vượt quá số lần rời khỏi màn hình làm bài cho phép. Hệ thống đã tự động nộp bài.',
            'error'
          );
          return;
        }
        setTabWarningOpen(true);
      } catch {
        if (!completedRef.current) {
          setTabWarningOpen(true);
        }
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        triggerTabSwitch('visibilitychange');
      }
    };

    const onWindowBlur = () => {
      if (filePickerActiveRef.current) return;
      triggerTabSwitch('window_blur');
    };

    const onWindowFocus = () => {
      if (filePickerActiveRef.current) {
        clearFilePickerGuard(500);
      }
    };

    const onFullscreenChange = () => {
      if (filePickerActiveRef.current) return;
      if (attemptRef.current?.requireFullscreen !== false && !document.fullscreenElement) {
        triggerTabSwitch('fullscreen_exit');
      }
    };

    const onKeyDown = (e) => {
      const key = e.key?.toLowerCase();
      const hasModifier = e.ctrlKey || e.metaKey;
      const editable = isEditableElement(e.target);
      if (
        e.key === 'F12' ||
        (!editable && hasModifier && ['c', 'u', 'p', 's'].includes(key)) ||
        (editable && hasModifier && ['u', 'p', 's'].includes(key)) ||
        (hasModifier && e.shiftKey && ['i', 'j', 'c'].includes(key))
      ) {
        e.preventDefault();
      }
    };

    const onContextMenu = (e) => {
      if (!isEditableElement(e.target)) {
        e.preventDefault();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    document.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('focus', onWindowFocus);
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      document.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('focus', onWindowFocus);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [attemptId, attemptStatus, awaitingFullscreen, clearFilePickerGuard, finishAndRedirect]);

  const closeSubmitModal = useCallback(() => setSubmitModalOpen(false), []);
  const closeTabWarningModal = useCallback(() => setTabWarningOpen(false), []);

  const updateAnswerForQuestion = (questionId, nextValue, isEmpty = false) => {
    const nextAnswers = { ...answersRef.current };
    if (isEmpty) {
      delete nextAnswers[questionId];
    } else {
      nextAnswers[questionId] = nextValue;
    }
    answersRef.current = nextAnswers;
    setAnswers(nextAnswers);
    scheduleAutosave(nextAnswers, flaggedRef.current);
  };

  const handleSelectOption = (questionId, optionKey) => {
    updateAnswerForQuestion(questionId, optionKey, !optionKey);
  };

  const handleSelectTrueFalse = (questionId, subKey, value) => {
    const current =
      answersRef.current[questionId] && typeof answersRef.current[questionId] === 'object'
        ? { ...answersRef.current[questionId] }
        : {};
    current[subKey] = value;
    updateAnswerForQuestion(questionId, current, false);
  };

  const handleShortAnswerChange = (questionId, textValue) => {
    updateAnswerForQuestion(questionId, textValue, textValue === '');
  };

  const handleEssayChange = (questionId, patch) => {
    const current =
      answersRef.current[questionId] && typeof answersRef.current[questionId] === 'object'
        ? answersRef.current[questionId]
        : { text: '', imageUrl: '' };
    const nextEssay = {
      text: patch.text !== undefined ? patch.text : current.text || '',
      imageUrl: patch.imageUrl !== undefined ? patch.imageUrl : current.imageUrl || '',
    };
    const isEmpty = !nextEssay.text && !nextEssay.imageUrl;
    updateAnswerForQuestion(questionId, nextEssay, isEmpty);
  };

  const handleEssayImageUpload = async (questionId, e) => {
    const file = e.target.files?.[0];
    if (e.target) e.target.value = '';
    clearFilePickerGuard(200);
    if (!file) return;

    if (file.size > 15 * 1024 * 1024) {
      toast.error('Ảnh bài làm vượt quá giới hạn 15MB.');
      return;
    }

    setUploadingEssayId(String(questionId));
    try {
      const res = await uploadApi.uploadMedia(file);
      if (!res?.media?.url) {
        throw new Error('Không nhận được đường dẫn ảnh.');
      }
      handleEssayChange(questionId, { imageUrl: res.media.url });
      toast.success('Đã tải ảnh bài làm tự luận.');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể tải ảnh bài làm lên.'));
    } finally {
      setUploadingEssayId('');
    }
  };

  const handleJumpToQuestion = useCallback((index) => {
    setCurrentIndex(index);
    const el = questionRefs.current[index];
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  useEffect(() => {
    if (!questions.length || typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length > 0) {
          const idx = Number(visible[0].target.getAttribute('data-question-index'));
          if (!Number.isNaN(idx)) setCurrentIndex(idx);
        }
      },
      { rootMargin: '-72px 0px -65% 0px', threshold: 0.05 }
    );

    questions.forEach((_, idx) => {
      const node = questionRefs.current[idx];
      if (node) observer.observe(node);
    });

    return () => observer.disconnect();
  }, [questions]);

  const handleToggleFlag = (questionId) => {
    const exists = flaggedRef.current.includes(questionId);
    const nextFlagged = exists
      ? flaggedRef.current.filter((id) => id !== questionId)
      : [...flaggedRef.current, questionId];
    flaggedRef.current = nextFlagged;
    setFlaggedQuestions(nextFlagged);
    scheduleAutosave(answersRef.current, nextFlagged);
  };

  const enterFullscreen = useCallback(async () => {
    try {
      if (document.documentElement?.requestFullscreen && !document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Ignore fullscreen denial on restricted browsers
    } finally {
      setAwaitingFullscreen(false);
    }
  }, []);

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl p-6">
        <LoadingSkeleton rows={4} />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="mx-auto max-w-2xl space-y-4 p-6">
        <ErrorBanner message={loadError} />
        <Link to={isAuthenticated ? getHomeRouteForRole(user?.role) : '/public-exams'}>
          <Button variant="secondary">
            {isAuthenticated ? 'Quay lại danh sách bài kiểm tra' : 'Về Kho đề thi công khai'}
          </Button>
        </Link>
      </div>
    );
  }

  if (needsGuestForm && publicExamMeta) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4F7FC] p-4">
        <div className="w-full max-w-lg rounded-2xl border border-[#E5EAF2] bg-white p-6 shadow-[0_4px_20px_rgba(15,23,42,0.05)] sm:p-8">
          <div className="mb-5 space-y-2 border-b border-[#E2E8F0] pb-4">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Bài kiểm tra công khai • Không cần đăng nhập</span>
            </div>
            <h1 className="text-xl font-semibold text-[#0F172A]">{publicExamMeta.title}</h1>
            <p className="text-xs text-[#475569]">
              {[
                publicExamMeta.subject,
                publicExamMeta.grade,
                publicExamMeta.teacher?.fullName ? `GV: ${publicExamMeta.teacher.fullName}` : '',
              ]
                .filter(Boolean)
                .join(' • ')}
            </p>
            <div className="flex flex-wrap gap-3 pt-1 text-xs text-[#475569]">
              <span>
                Thời gian: <strong className="text-[#0F172A]">{publicExamMeta.durationMinutes} phút</strong>
              </span>
              <span>
                Số câu: <strong className="text-[#0F172A]">{publicExamMeta.totalQuestions} câu</strong>
              </span>
            </div>
          </div>

          {!publicExamMeta.canStart ? (
            <div className="space-y-4">
              <ErrorBanner
                message={
                  publicExamMeta.notOpenedYet
                    ? 'Bài kiểm tra này chưa đến thời gian mở đề.'
                    : 'Bài kiểm tra này đã hết thời gian làm bài.'
                }
              />
              <Link to="/public-exams">
                <Button variant="secondary" className="w-full">
                  Về Kho đề thi công khai
                </Button>
              </Link>
            </div>
          ) : (
            <form onSubmit={handleGuestStartSubmit} className="space-y-4">
              <p className="text-sm text-[#475569]">
                Vui lòng nhập thông tin thí sinh để bắt đầu làm bài:
              </p>

              <ErrorBanner message={guestFormError} />

              <div>
                <label htmlFor="guest-fullName" className="mb-1.5 block text-sm font-medium text-[#0F172A]">
                  Họ và tên <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  id="guest-fullName"
                  type="text"
                  required
                  value={guestForm.fullName}
                  onChange={(e) =>
                    setGuestForm((prev) => ({ ...prev, fullName: e.target.value }))
                  }
                  placeholder="VD: Nguyễn Văn An"
                  className="h-10 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="guest-className" className="mb-1.5 block text-sm font-medium text-[#0F172A]">
                    Lớp <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    id="guest-className"
                    type="text"
                    required
                    value={guestForm.className}
                    onChange={(e) =>
                      setGuestForm((prev) => ({ ...prev, className: e.target.value }))
                    }
                    placeholder="VD: 12A1"
                    className="h-10 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="guest-school" className="mb-1.5 block text-sm font-medium text-[#0F172A]">
                    Trường học <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    id="guest-school"
                    type="text"
                    required
                    value={guestForm.school}
                    onChange={(e) =>
                      setGuestForm((prev) => ({ ...prev, school: e.target.value }))
                    }
                    placeholder="VD: THPT Chu Văn An"
                    className="h-10 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
                  />
                </div>
              </div>

              <Button type="submit" loading={startingGuest} className="w-full" size="lg">
                Bắt đầu làm bài
              </Button>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-3 text-xs text-[#475569]">
                <Link to="/public-exams" className="hover:text-[#0F172A] hover:underline">
                  ← Về Kho đề công khai
                </Link>
                <Link
                  to="/login"
                  state={{ from: location }}
                  className="font-medium text-[#1E6BF1] hover:underline"
                >
                  Đã có tài khoản? Đăng nhập
                </Link>
              </div>
            </form>
          )}
        </div>
      </div>
    );
  }

  if (awaitingFullscreen && attempt) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4F7FC] p-4">
        <div className="w-full max-w-md rounded-2xl border border-[#E5EAF2] bg-white p-6 text-center shadow-[0_4px_20px_rgba(15,23,42,0.05)] space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#EEF4FF] text-[#1E6BF1]">
            <Maximize2 className="h-6 w-6" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-[#0F172A]">{attempt.title}</h1>
            <p className="mt-1.5 text-sm text-[#475569]">
              Bài thi yêu cầu chế độ <strong>Toàn màn hình</strong> và giám sát rời trang để đảm
              bảo công bằng.
            </p>
          </div>
          <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-left text-xs text-[#475569] space-y-1">
            <p>• Thời gian làm bài: <strong>{attempt.durationMinutes} phút</strong> ({questions.length} câu hỏi)</p>
            <p>
              • Giới hạn vi phạm rời màn hình:{' '}
              <strong>
                {attempt.maxTabSwitches > 0
                  ? `Tối đa ${attempt.maxTabSwitches} lần`
                  : 'Cảnh báo & ghi nhật ký'}
              </strong>
            </p>
            <p>• Hệ thống chặn sao chép nội dung đề thi và tự động lưu bài liên tục.</p>
          </div>
          <Button onClick={enterFullscreen} className="w-full" size="lg">
            <Maximize2 className="h-4 w-4" aria-hidden="true" />
            <span>Bật Toàn màn hình & Làm bài</span>
          </Button>
        </div>
      </div>
    );
  }

  const answeredCount = questions.filter((q) => isQuestionAnswered(q, answers[q._id])).length;

  const isUrgent = remainingMs !== null && remainingMs <= 60 * 1000;
  const isWarningTime =
    remainingMs !== null && remainingMs > 60 * 1000 && remainingMs <= 5 * 60 * 1000;
  const timerColor = isUrgent
    ? 'border-red-300 bg-red-50 text-[#DC2626]'
    : isWarningTime
      ? 'border-amber-300 bg-amber-50 text-[#D97706]'
      : 'border-[#E5EAF2] bg-[#F4F7FC] text-[#0F172A]';

  return (
    <div
      className="min-h-screen bg-[#F4F7FC] text-[#0F172A] flex flex-col"
      onContextMenu={(e) => {
        if (!isEditableElement(e.target)) e.preventDefault();
      }}
      onCopy={(e) => {
        if (!isEditableElement(e.target)) e.preventDefault();
      }}
      onCut={(e) => {
        if (!isEditableElement(e.target)) e.preventDefault();
      }}
    >
      {/* Top Distraction-Free Header */}
      <header className="sticky top-0 z-30 h-14 border-b border-[#E5EAF2] bg-white">
        <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-3 px-4">
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-sm font-semibold text-[#0F172A] sm:text-base">
              {attempt?.title}
            </h1>
            <p className="truncate text-[11px] text-[#475569]">
              {attempt?.isGuest && attempt?.guestInfo?.fullName
                ? `${attempt.guestInfo.fullName} • ${attempt.guestInfo.className} • ${attempt.guestInfo.school} • `
                : ''}
              {saveStatus || 'Đang làm bài'}
            </p>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div
              className="hidden sm:inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E5EAF2] bg-white px-2.5 py-1 text-xs font-medium text-[#475569]"
              title="Số lần rời khỏi màn hình làm bài"
            >
              <ShieldAlert
                className={`h-3.5 w-3.5 ${tabSwitchCount > 0 ? 'text-[#DC2626]' : 'text-[#64748B]'}`}
                aria-hidden="true"
              />
              <span className="tabular-nums">
                {attempt?.maxTabSwitches > 0
                  ? `Rời trang: ${tabSwitchCount}/${attempt.maxTabSwitches}`
                  : `Cảnh báo: ${tabSwitchCount}`}
              </span>
            </div>

            <div
              aria-live="off"
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-1.5 text-sm font-semibold tabular-nums ${timerColor}`}
            >
              <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{remainingMs !== null ? formatCountdown(remainingMs) : '--:--'}</span>
            </div>

            <Button size="sm" onClick={() => setSubmitModalOpen(true)} loading={submitting}>
              Nộp bài
            </Button>
          </div>
        </div>
      </header>

      {attempt?.nearCloseWarning && (
        <div
          role="status"
          className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-xs font-medium text-amber-900"
        >
          <span className="inline-flex items-center gap-1.5">
            <AlertTriangle className="h-3.5 w-3.5 text-[#D97706]" aria-hidden="true" />
            Lưu ý: Bài kiểm tra sắp đến thời hạn đóng đề. Hệ thống sẽ tự động thu bài khi đến hạn
            đóng đề.
          </span>
        </div>
      )}

      {/* Main Workspace: All questions rendered in a clean Azota-style scroll sheet */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_296px] items-start">
          <div className="space-y-4">
            {questions.map((question, qIdx) => {
              const qType = question?.questionType || 'mcq';
              const isFlagged = flaggedQuestions.includes(question._id);
              const qAnswer = answers[question._id] ?? null;
              const isActive = qIdx === currentIndex;
              const isUploadingThisEssay = uploadingEssayId === String(question._id);
              const tfAnswerObj =
                qType === 'true_false' && qAnswer && typeof qAnswer === 'object' ? qAnswer : {};
              const essayAnswerObj =
                qType === 'essay' && qAnswer && typeof qAnswer === 'object'
                  ? qAnswer
                  : { text: '', imageUrl: '' };

              return (
                <section
                  key={question._id}
                  id={`exam-question-${qIdx}`}
                  ref={(el) => {
                    questionRefs.current[qIdx] = el;
                  }}
                  data-question-index={qIdx}
                  aria-label={`Câu hỏi ${qIdx + 1}`}
                  onMouseDown={() => setCurrentIndex(qIdx)}
                  onFocus={() => setCurrentIndex(qIdx)}
                  style={{ userSelect: 'none', WebkitUserSelect: 'none', MozUserSelect: 'none' }}
                  className={`scroll-mt-20 select-none rounded-2xl border bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] transition-colors sm:p-6 ${
                    isActive ? 'border-[#1E6BF1]/50 ring-1 ring-[#1E6BF1]/15' : 'border-[#E5EAF2]'
                  }`}
                >
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#EEF2F7] pb-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-[#1E6BF1]">
                        Câu {qIdx + 1} / {questions.length}
                      </span>
                      <span className="rounded-md border border-[#C7DBFF] bg-[#EEF4FF] px-2 py-0.5 text-[11px] font-medium text-[#1E6BF1]">
                        {QUESTION_TYPE_LABELS[qType] || QUESTION_TYPE_LABELS.mcq}
                      </span>
                      <span className="rounded-md border border-[#E5EAF2] bg-[#F4F7FC] px-2 py-0.5 text-[11px] font-medium text-[#475569] tabular-nums">
                        {question.points ?? 1} điểm
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleFlag(question._id)}
                      aria-pressed={isFlagged}
                      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                        isFlagged
                          ? 'border-[#D97706] bg-amber-50 text-[#D97706]'
                          : 'border-[#E5EAF2] bg-white text-[#475569] hover:bg-[#F4F7FC]'
                      }`}
                    >
                      <Flag className={`h-3.5 w-3.5 ${isFlagged ? 'fill-current' : ''}`} />
                      <span>Đánh dấu xem lại</span>
                    </button>
                  </div>

                  <p className="whitespace-pre-wrap text-base font-medium leading-relaxed text-[#0F172A]">
                    <MathText text={question.content} />
                  </p>

                  {question.media?.url && (
                    <div className="mt-4">
                      <QuestionMediaBox media={question.media} />
                    </div>
                  )}

                  {/* 1. MCQ */}
                  {qType === 'mcq' && (
                    <div
                      role="radiogroup"
                      aria-label={`Các phương án trả lời câu ${qIdx + 1}`}
                      className="mt-5 space-y-2.5"
                    >
                      {(question.options || []).map((opt) => {
                        const isSelected = qAnswer === opt.key;
                        const displayLabel = opt.label || opt.key;
                        return (
                          <button
                            key={opt.key}
                            type="button"
                            role="radio"
                            aria-checked={isSelected}
                            onClick={() => handleSelectOption(question._id, opt.key)}
                            className={`flex w-full items-start gap-3 rounded-xl border px-4 py-3 text-left text-sm transition-colors ${
                              isSelected
                                ? 'border-[#1E6BF1] bg-[#EEF4FF] text-[#0F172A]'
                                : 'border-[#E5EAF2] bg-white text-[#0F172A] hover:bg-[#F4F7FC]'
                            }`}
                          >
                            <span
                              className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-semibold ${
                                isSelected
                                  ? 'border-[#1E6BF1] bg-[#1E6BF1] text-white'
                                  : 'border-[#CBD5E1] bg-[#F4F7FC] text-[#475569]'
                              }`}
                            >
                              {displayLabel}
                            </span>
                            <span className="flex-1 whitespace-pre-wrap pt-0.5 leading-relaxed">
                              <MathText text={opt.text} />
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* 2. True/False (THPT 2025) */}
                  {qType === 'true_false' && (
                    <div className="mt-5 space-y-2.5">
                      <p className="text-xs text-[#475569]">
                        Chọn <strong>Đúng</strong> hoặc <strong>Sai</strong> cho từng mệnh đề a, b, c, d:
                      </p>
                      {(question.subQuestions || []).map((sub) => {
                        const val = tfAnswerObj[sub.key];
                        return (
                          <div
                            key={sub.key}
                            className="flex flex-col gap-3 rounded-xl border border-[#E5EAF2] bg-[#F8FAFD] p-3.5 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="flex-1 text-sm text-[#0F172A] leading-relaxed">
                              <span className="mr-2 font-semibold text-[#1E6BF1]">{sub.key})</span>
                              <MathText text={sub.text} />
                            </div>
                            <div className="flex shrink-0 items-center gap-2">
                              <button
                                type="button"
                                aria-pressed={val === true}
                                onClick={() => handleSelectTrueFalse(question._id, sub.key, true)}
                                className={`rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                                  val === true
                                    ? 'border-[#16A34A] bg-[#16A34A] text-white'
                                    : 'border-[#E5EAF2] bg-white text-[#475569] hover:bg-[#F4F7FC]'
                                }`}
                              >
                                Đúng
                              </button>
                              <button
                                type="button"
                                aria-pressed={val === false}
                                onClick={() => handleSelectTrueFalse(question._id, sub.key, false)}
                                className={`rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                                  val === false
                                    ? 'border-[#DC2626] bg-[#DC2626] text-white'
                                    : 'border-[#E5EAF2] bg-white text-[#475569] hover:bg-[#F4F7FC]'
                                }`}
                              >
                                Sai
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* 3. Short Answer */}
                  {qType === 'short_answer' && (
                    <div className="mt-5 space-y-2 rounded-xl border border-[#E5EAF2] bg-[#F8FAFD] p-4">
                      <label
                        htmlFor={`short-ans-${question._id}`}
                        className="block text-xs font-semibold text-[#0F172A]"
                      >
                        Câu trả lời ngắn của bạn
                      </label>
                      <input
                        id={`short-ans-${question._id}`}
                        type="text"
                        value={typeof qAnswer === 'string' ? qAnswer : ''}
                        onChange={(e) => handleShortAnswerChange(question._id, e.target.value)}
                        placeholder="Nhập đáp án (VD: 2.5 hoặc -12)..."
                        style={{ userSelect: 'text', WebkitUserSelect: 'text' }}
                        className="select-text h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
                      />
                      <p className="text-[11px] text-[#64748B]">
                        Đối với số thập phân, hệ thống hỗ trợ cả dấu chấm (2.5) và dấu phẩy (2,5).
                      </p>
                    </div>
                  )}

                  {/* 4. Essay */}
                  {qType === 'essay' && (
                    <div className="mt-5 space-y-3 rounded-xl border border-[#E5EAF2] bg-[#F8FAFD] p-4">
                      <div>
                        <label
                          htmlFor={`essay-ans-${question._id}`}
                          className="mb-1.5 block text-xs font-semibold text-[#0F172A]"
                        >
                          Bài làm tự luận
                        </label>
                        <textarea
                          id={`essay-ans-${question._id}`}
                          rows={5}
                          value={essayAnswerObj.text || ''}
                          onChange={(e) =>
                            handleEssayChange(question._id, { text: e.target.value })
                          }
                          placeholder="Trình bày lời giải chi tiết tại đây hoặc tải lên ảnh bài làm viết tay bên dưới..."
                          style={{ userSelect: 'text', WebkitUserSelect: 'text' }}
                          className="select-text w-full rounded-lg border border-[#CBD5E1] bg-white p-3 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
                        />
                      </div>

                      <div className="space-y-2 border-t border-[#E5EAF2] pt-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-medium text-[#475569]">
                            Ảnh bài viết tay (không bắt buộc, tối đa 15MB)
                          </span>
                          <div className="flex items-center gap-2">
                            <input
                              ref={(el) => {
                                essayFileInputsRef.current[question._id] = el;
                              }}
                              type="file"
                              accept=".png,.jpg,.jpeg,.webp,.gif"
                              disabled={Boolean(uploadingEssayId)}
                              onChange={(e) => handleEssayImageUpload(question._id, e)}
                              className="hidden"
                            />
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              loading={isUploadingThisEssay}
                              disabled={Boolean(uploadingEssayId) && !isUploadingThisEssay}
                              onClick={() => {
                                filePickerActiveRef.current = true;
                                clearFilePickerGuard(60000);
                                essayFileInputsRef.current[question._id]?.click();
                              }}
                            >
                              <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>
                                {essayAnswerObj.imageUrl ? 'Đổi ảnh bài làm' : 'Tải ảnh bài làm'}
                              </span>
                            </Button>
                            {essayAnswerObj.imageUrl && (
                              <Button
                                type="button"
                                size="sm"
                                variant="danger-outline"
                                onClick={() =>
                                  handleEssayChange(question._id, { imageUrl: '' })
                                }
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Xóa ảnh</span>
                              </Button>
                            )}
                          </div>
                        </div>

                        {essayAnswerObj.imageUrl && (
                          <QuestionMediaBox
                            media={{
                              type: 'image',
                              url: essayAnswerObj.imageUrl,
                              fileName: 'Ảnh bài làm viết tay',
                            }}
                            compact
                          />
                        )}
                      </div>
                    </div>
                  )}
                </section>
              );
            })}

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5EAF2] bg-white px-5 py-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
              <span className="text-sm font-medium text-[#475569] tabular-nums">
                Đã hoàn thành <strong className="text-[#0F172A]">{answeredCount}/{questions.length}</strong> câu hỏi
              </span>
              <Button onClick={() => setSubmitModalOpen(true)} loading={submitting} size="lg">
                Nộp bài
              </Button>
            </div>
          </div>

          {/* Question Navigator Sidebar */}
          <ExamNavigatorSidebar
            questions={questions}
            answers={answers}
            flaggedQuestions={flaggedQuestions}
            currentIndex={currentIndex}
            onSelectQuestion={handleJumpToQuestion}
            onRequestSubmit={() => setSubmitModalOpen(true)}
            submitting={submitting}
          />
        </div>
      </main>

      <ExamSubmitModal
        isOpen={submitModalOpen}
        onClose={closeSubmitModal}
        onConfirm={() => handleSubmitExam({ isTimeout: false })}
        totalQuestions={questions.length}
        answeredCount={answeredCount}
        flaggedCount={flaggedQuestions.length}
        loading={submitting}
      />

      <TabWarningModal
        isOpen={tabWarningOpen}
        onClose={closeTabWarningModal}
        tabSwitchCount={tabSwitchCount}
        maxTabSwitches={attempt?.maxTabSwitches ?? 0}
        requireFullscreen={attempt?.requireFullscreen !== false}
        onReenterFullscreen={enterFullscreen}
      />
    </div>
  );
}
