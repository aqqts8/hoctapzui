import crypto from 'node:crypto';
import { Submission } from '../models/Submission.js';
import { toPlainObject } from '../utils/sanitize.js';

const DISPLAY_LABELS = ['A', 'B', 'C', 'D'];
const TRUE_FALSE_KEYS = ['a', 'b', 'c', 'd'];
const TRUE_FALSE_WEIGHTS = [0, 0.1, 0.25, 0.5, 1];

export function getQuestionPoints(question) {
  const pts = Number(question?.points);
  return Number.isFinite(pts) && pts > 0 ? pts : 1;
}

export function sanitizePublicMedia(media) {
  if (!media || !media.url) return null;
  return {
    type: media.type,
    url: media.url,
    ...(media.fileName ? { fileName: media.fileName } : {}),
  };
}

export function normalizeShortAnswer(raw) {
  if (raw === null || raw === undefined) return '';
  const s = String(raw).trim().toLowerCase().replace(/\s+/g, ' ');
  if (!s) return '';
  const dotCandidate = s.replace(/,/g, '.');
  if (/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(dotCandidate)) {
    const num = Number(dotCandidate);
    if (Number.isFinite(num)) {
      return String(num === 0 ? 0 : num);
    }
  }
  return s;
}

export function hasNonEmptyAnswer(question, studentAnswer) {
  const qType = question?.questionType || 'mcq';
  if (studentAnswer === null || studentAnswer === undefined) return false;
  if (qType === 'mcq') {
    return typeof studentAnswer === 'string' && studentAnswer.trim().length > 0;
  }
  if (qType === 'true_false') {
    if (typeof studentAnswer !== 'object' || Array.isArray(studentAnswer)) return false;
    return TRUE_FALSE_KEYS.some(
      (k) => typeof (studentAnswer[k] ?? studentAnswer[k.toUpperCase()]) === 'boolean'
    );
  }
  if (qType === 'short_answer') {
    return String(studentAnswer).trim().length > 0;
  }
  if (qType === 'essay') {
    if (typeof studentAnswer === 'string') return studentAnswer.trim().length > 0;
    if (typeof studentAnswer === 'object' && !Array.isArray(studentAnswer)) {
      return Boolean(String(studentAnswer.text || '').trim() || String(studentAnswer.imageUrl || '').trim());
    }
    return false;
  }
  return false;
}

export function evaluateQuestionScore(question, studentAnswer, manualEntry = null) {
  const questionType = question?.questionType || 'mcq';
  const maxPoints = getQuestionPoints(question);

  if (questionType === 'mcq') {
    const selected = typeof studentAnswer === 'string' ? studentAnswer.trim().toUpperCase() : '';
    const isCorrect = Boolean(selected && selected === question.correctAnswer);
    return {
      questionType,
      earnedPoints: isCorrect ? maxPoints : 0,
      maxPoints,
      isCorrect,
      isManuallyGraded: false,
      matchCount: isCorrect ? 1 : 0,
    };
  }

  if (questionType === 'true_false') {
    const ansObj =
      studentAnswer && typeof studentAnswer === 'object' && !Array.isArray(studentAnswer)
        ? studentAnswer
        : {};
    let matchCount = 0;
    for (const sq of question.subQuestions || []) {
      const val = ansObj[sq.key] ?? ansObj[String(sq.key || '').toUpperCase()];
      if (typeof val === 'boolean' && val === Boolean(sq.isTrue)) {
        matchCount += 1;
      }
    }
    const factor = TRUE_FALSE_WEIGHTS[Math.min(4, Math.max(0, matchCount))] ?? 0;
    const earnedPoints = Math.round(maxPoints * factor * 10000) / 10000;
    return {
      questionType,
      earnedPoints,
      maxPoints,
      isCorrect: matchCount === 4,
      isManuallyGraded: false,
      matchCount,
    };
  }

  if (questionType === 'short_answer') {
    const studentNorm = normalizeShortAnswer(studentAnswer);
    const accepted = [question.correctText, ...(question.acceptedAnswers || [])]
      .map(normalizeShortAnswer)
      .filter(Boolean);
    const isCorrect = Boolean(studentNorm && accepted.includes(studentNorm));
    return {
      questionType,
      earnedPoints: isCorrect ? maxPoints : 0,
      maxPoints,
      isCorrect,
      isManuallyGraded: false,
      matchCount: isCorrect ? 1 : 0,
    };
  }

  // essay
  const hasManual =
    manualEntry &&
    manualEntry.earnedPoints !== undefined &&
    manualEntry.earnedPoints !== null &&
    Number.isFinite(Number(manualEntry.earnedPoints));
  const earnedPoints = hasManual
    ? Math.round(Math.min(maxPoints, Math.max(0, Number(manualEntry.earnedPoints))) * 100) / 100
    : 0;
  return {
    questionType: 'essay',
    earnedPoints,
    maxPoints,
    isCorrect: Boolean(hasManual && earnedPoints >= maxPoints),
    isManuallyGraded: Boolean(hasManual),
    matchCount: 0,
  };
}

export async function safeNotifyUsers(payload) {
  try {
    const mod = await import('./notificationService.js');
    if (typeof mod?.notifyUsers === 'function') {
      await mod.notifyUsers(payload);
    }
  } catch {
    // Non-blocking: notification service errors must never fail exam/grading requests
  }
}

export function shuffleArray(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(0, i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function computeEffectiveDeadline(startedAt, durationMinutes, closeAt = null) {
  const startMs = new Date(startedAt).getTime();
  const durationDeadlineMs = startMs + Number(durationMinutes) * 60000;
  if (closeAt) {
    const closeMs = new Date(closeAt).getTime();
    return new Date(Math.min(durationDeadlineMs, closeMs));
  }
  return new Date(durationDeadlineMs);
}

export function buildAttemptSnapshot(exam) {
  const rawQuestionIds = (exam.questions || []).map((q) => q._id);
  const questionOrder = exam.shuffleQuestions ? shuffleArray(rawQuestionIds) : [...rawQuestionIds];
  const optionOrders = {};

  for (const q of exam.questions || []) {
    if ((q.questionType || 'mcq') !== 'mcq') continue;
    const qId = String(q._id);
    const keys = (q.options || []).map((o) => o.key);
    optionOrders[qId] = exam.shuffleOptions ? shuffleArray(keys) : [...keys];
  }

  return { questionOrder, optionOrders };
}

export function getOrderedOptionsForQuestion(question, optionOrdersPlain) {
  const qId = String(question._id);
  const fallbackKeys = (question.options || []).map((o) => o.key);
  const order =
    Array.isArray(optionOrdersPlain?.[qId]) &&
    optionOrdersPlain[qId].length === fallbackKeys.length &&
    optionOrdersPlain[qId].length >= 2
      ? optionOrdersPlain[qId]
      : fallbackKeys;

  const byKey = new Map((question.options || []).map((opt) => [opt.key, opt.text]));
  return order.map((origKey, idx) => ({
    key: origKey,
    label: DISPLAY_LABELS[idx] || origKey,
    text: byKey.get(origKey) || '',
  }));
}

export function formatAttemptQuestions(exam, attempt) {
  const questionMap = new Map((exam.questions || []).map((q) => [String(q._id), q]));
  const optionOrdersPlain = toPlainObject(attempt.optionOrders);
  const orderedIds = Array.isArray(attempt.questionOrder) && attempt.questionOrder.length > 0
    ? attempt.questionOrder
    : (exam.questions || []).map((q) => q._id);

  const result = [];
  for (const rawId of orderedIds) {
    const q = questionMap.get(String(rawId));
    if (!q) continue;
    const questionType = q.questionType || 'mcq';
    const item = {
      _id: q._id,
      questionType,
      points: getQuestionPoints(q),
      media: sanitizePublicMedia(q.media),
      content: q.content,
    };

    if (questionType === 'mcq') {
      item.options = getOrderedOptionsForQuestion(q, optionOrdersPlain);
    } else if (questionType === 'true_false') {
      item.subQuestions = (q.subQuestions || []).map((sq) => ({
        key: sq.key,
        text: sq.text,
      }));
    }

    result.push(item);
  }
  return result;
}

export function gradeSubmission(questions, answersInput, manualGradesInput = {}) {
  const answers = toPlainObject(answersInput);
  const manualGrades = toPlainObject(manualGradesInput);
  const totalQuestions = Array.isArray(questions) ? questions.length : 0;

  let correctCount = 0;
  let maxScore = 0;
  let autoEarned = 0;
  let totalEarned = 0;
  let essayCount = 0;
  let gradedEssayCount = 0;

  for (const q of questions || []) {
    const qId = String(q._id);
    const res = evaluateQuestionScore(q, answers[qId], manualGrades[qId]);
    maxScore += res.maxPoints;
    totalEarned += res.earnedPoints;

    if (res.questionType === 'essay') {
      essayCount += 1;
      if (res.isManuallyGraded) {
        gradedEssayCount += 1;
      }
    } else {
      autoEarned += res.earnedPoints;
    }

    if (res.isCorrect) {
      correctCount += 1;
    }
  }

  const roundedMaxScore = Math.round(maxScore * 100) / 100;
  const roundedAutoScore = Math.round(autoEarned * 100) / 100;
  const score =
    maxScore > 0 ? Math.round((totalEarned / maxScore) * 10 * 100) / 100 : 0;
  const gradingStatus =
    essayCount === 0
      ? 'auto_graded'
      : gradedEssayCount < essayCount
        ? 'pending_manual'
        : 'graded';

  return {
    correctCount,
    totalQuestions,
    score,
    autoScore: roundedAutoScore,
    maxScore: roundedMaxScore,
    gradingStatus,
  };
}

export function formatAttemptSummary(attempt, exam = null) {
  const isFinished = attempt.status !== 'in_progress';
  const totalQuestions = exam?.questions?.length ?? attempt.totalQuestions ?? 0;
  const computedMaxScore =
    attempt.maxScore && attempt.maxScore > 0
      ? attempt.maxScore
      : exam?.questions?.length
        ? Math.round(exam.questions.reduce((s, q) => s + getQuestionPoints(q), 0) * 100) / 100
        : totalQuestions;

  const guestInfo = attempt.isGuest
    ? {
        fullName: attempt.guestInfo?.fullName || '',
        className: attempt.guestInfo?.className || '',
        school: attempt.guestInfo?.school || '',
      }
    : null;

  return {
    _id: attempt._id,
    examId: attempt.examId,
    classId: attempt.classId || null,
    studentId: attempt.studentId || null,
    isGuest: Boolean(attempt.isGuest),
    ...(guestInfo ? { guestInfo } : {}),
    attemptNumber: attempt.attemptNumber,
    status: attempt.status,
    gradingStatus: attempt.gradingStatus || 'auto_graded',
    startedAt: attempt.startedAt,
    effectiveDeadline: attempt.effectiveDeadline,
    submittedAt: attempt.submittedAt || null,
    durationSeconds: attempt.durationSeconds || 0,
    tabSwitchCount: attempt.tabSwitchCount || 0,
    tabSwitchLogs: attempt.tabSwitchLogs || [],
    autoSubmitReason: attempt.autoSubmitReason || null,
    correctCount: isFinished ? (attempt.correctCount ?? 0) : 0,
    totalQuestions,
    score: isFinished ? (attempt.score ?? 0) : 0,
    autoScore: isFinished ? (attempt.autoScore ?? attempt.score ?? 0) : 0,
    maxScore: computedMaxScore,
    ...(exam
      ? {
          title: exam.title,
          description: exam.description || '',
          durationMinutes: exam.durationMinutes,
          maxTabSwitches: exam.maxTabSwitches,
          allowReview: Boolean(exam.allowReview),
        }
      : {}),
  };
}

export function formatActiveAttemptPayload(attempt, exam, now = new Date()) {
  const startedAtMs = new Date(attempt.startedAt).getTime();
  const nearCloseWarning = Boolean(
    exam.closeAt &&
      startedAtMs + Number(exam.durationMinutes) * 60000 > new Date(exam.closeAt).getTime()
  );

  return {
    attempt: {
      _id: attempt._id,
      examId: exam._id,
      title: exam.title,
      description: exam.description || '',
      durationMinutes: exam.durationMinutes,
      startedAt: attempt.startedAt,
      effectiveDeadline: attempt.effectiveDeadline,
      serverNow: now,
      maxTabSwitches: exam.maxTabSwitches,
      requireFullscreen: exam.requireFullscreen !== false,
      tabSwitchCount: attempt.tabSwitchCount || 0,
      status: attempt.status,
      answers: toPlainObject(attempt.answers),
      flaggedQuestions: Array.isArray(attempt.flaggedQuestions)
        ? [...attempt.flaggedQuestions]
        : [],
      isGuest: Boolean(attempt.isGuest),
      ...(attempt.isGuest
        ? {
            guestInfo: {
              fullName: attempt.guestInfo?.fullName || '',
              className: attempt.guestInfo?.className || '',
              school: attempt.guestInfo?.school || '',
            },
          }
        : {}),
      nearCloseWarning,
    },
    questions: formatAttemptQuestions(exam, attempt),
  };
}

export function buildAttemptDetails(attempt, exam) {
  const questionMap = new Map((exam.questions || []).map((q) => [String(q._id), q]));
  const optionOrdersPlain = toPlainObject(attempt.optionOrders);
  const answers = toPlainObject(attempt.answers);
  const manualGrades = toPlainObject(attempt.manualGrades);
  const orderedIds = Array.isArray(attempt.questionOrder) && attempt.questionOrder.length > 0
    ? attempt.questionOrder
    : (exam.questions || []).map((q) => q._id);

  const details = [];
  orderedIds.forEach((rawId, idx) => {
    const q = questionMap.get(String(rawId));
    if (!q) return;
    const qId = String(q._id);
    const questionType = q.questionType || 'mcq';
    const studentAnswer = answers[qId] !== undefined ? answers[qId] : null;
    const manualEntry = manualGrades[qId] || null;
    const evalRes = evaluateQuestionScore(q, studentAnswer, manualEntry);

    const baseDetail = {
      _id: q._id,
      orderIndex: idx + 1,
      questionType,
      points: evalRes.maxPoints,
      media: sanitizePublicMedia(q.media),
      content: q.content,
      studentAnswer,
      earnedPoints: evalRes.earnedPoints,
      maxPoints: evalRes.maxPoints,
      isCorrect: evalRes.isCorrect,
      manualFeedback: manualEntry?.feedback || '',
      isManuallyGraded: evalRes.isManuallyGraded,
      explanation: q.explanation || '',
    };

    if (questionType === 'mcq') {
      const options = getOrderedOptionsForQuestion(q, optionOrdersPlain);
      const studentOpt = options.find((o) => o.key === studentAnswer);
      const correctOpt = options.find((o) => o.key === q.correctAnswer);
      details.push({
        ...baseDetail,
        options,
        studentAnswerLabel: studentOpt ? studentOpt.label : null,
        correctAnswer: q.correctAnswer,
        correctAnswerLabel: correctOpt ? correctOpt.label : q.correctAnswer,
      });
    } else if (questionType === 'true_false') {
      const ansObj =
        studentAnswer && typeof studentAnswer === 'object' && !Array.isArray(studentAnswer)
          ? studentAnswer
          : {};
      const studentSubAnswers = {};
      const subQuestions = (q.subQuestions || []).map((sq) => {
        const rawVal = ansObj[sq.key] ?? ansObj[String(sq.key || '').toUpperCase()];
        const stVal = typeof rawVal === 'boolean' ? rawVal : null;
        studentSubAnswers[sq.key] = stVal;
        return {
          key: sq.key,
          text: sq.text,
          isTrue: Boolean(sq.isTrue),
          studentAnswer: stVal,
        };
      });
      details.push({
        ...baseDetail,
        options: [],
        subQuestions,
        studentSubAnswers,
        matchCount: evalRes.matchCount,
      });
    } else if (questionType === 'short_answer') {
      details.push({
        ...baseDetail,
        options: [],
        correctText: q.correctText || '',
        acceptedAnswers: Array.isArray(q.acceptedAnswers) ? [...q.acceptedAnswers] : [],
      });
    } else {
      details.push({
        ...baseDetail,
        options: [],
        sampleAnswer: q.sampleAnswer || '',
        gradedAt: manualEntry?.gradedAt || null,
        gradedBy: manualEntry?.gradedBy || null,
      });
    }
  });

  return details;
}

export async function finalizeAttempt(
  attempt,
  exam,
  { status = 'submitted', autoSubmitReason = null, now = new Date(), answersOverride, flaggedOverride } = {}
) {
  if (attempt.status !== 'in_progress') {
    return attempt;
  }

  const finalAnswers =
    answersOverride !== undefined ? answersOverride : toPlainObject(attempt.answers);
  const finalFlagged =
    flaggedOverride !== undefined ? flaggedOverride : attempt.flaggedQuestions || [];

  const { correctCount, totalQuestions, score, autoScore, maxScore, gradingStatus } =
    gradeSubmission(exam.questions, finalAnswers, attempt.manualGrades);

  const deadlineMs = new Date(attempt.effectiveDeadline).getTime();
  const submittedAt =
    autoSubmitReason === 'timeout'
      ? new Date(Math.min(now.getTime(), deadlineMs))
      : now;

  const durationSeconds = Math.max(
    0,
    Math.round((submittedAt.getTime() - new Date(attempt.startedAt).getTime()) / 1000)
  );

  const updated = await Submission.findOneAndUpdate(
    { _id: attempt._id, status: 'in_progress' },
    {
      $set: {
        status,
        autoSubmitReason,
        submittedAt,
        durationSeconds,
        answers: finalAnswers,
        flaggedQuestions: finalFlagged,
        correctCount,
        totalQuestions,
        score,
        autoScore,
        maxScore,
        gradingStatus,
      },
    },
    { new: true }
  );

  if (!updated) {
    return Submission.findById(attempt._id);
  }
  return updated;
}

export async function autoFinalizeIfExpired(attempt, exam, now = new Date()) {
  if (!attempt || attempt.status !== 'in_progress') {
    return { expired: false, attempt };
  }
  if (now.getTime() >= new Date(attempt.effectiveDeadline).getTime()) {
    const finalized = await finalizeAttempt(attempt, exam, {
      status: 'auto_submitted',
      autoSubmitReason: 'timeout',
      now,
    });
    return { expired: true, attempt: finalized };
  }
  return { expired: false, attempt };
}

export function computeStudentExamSummary(exam, attemptsList, now = new Date()) {
  const sorted = [...attemptsList].sort((a, b) => a.attemptNumber - b.attemptNumber);
  const activeAttempt = sorted.find(
    (a) =>
      a.status === 'in_progress' &&
      now.getTime() < new Date(a.effectiveDeadline).getTime()
  );
  const submittedAttempts = sorted.filter((a) => a.status !== 'in_progress');
  const attemptsUsed = sorted.length;

  let bestScore = null;
  let bestAttemptId = null;
  for (const att of submittedAttempts) {
    if (bestScore === null || att.score > bestScore) {
      bestScore = att.score;
      bestAttemptId = att._id;
    }
  }
  const latestSubmitted =
    submittedAttempts.length > 0
      ? submittedAttempts[submittedAttempts.length - 1]
      : null;

  const isBeforeOpen = Boolean(exam.openAt && now.getTime() < new Date(exam.openAt).getTime());
  const isAfterClose = Boolean(exam.closeAt && now.getTime() >= new Date(exam.closeAt).getTime());

  let status = 'Chưa làm';
  if (activeAttempt) {
    status = 'Đang làm dở';
  } else if (submittedAttempts.length > 0) {
    status = 'Đã nộp';
  } else if (isAfterClose) {
    status = 'Đã hết hạn';
  }

  const canStart = Boolean(
    activeAttempt ||
      (attemptsUsed < exam.maxAttempts && !isBeforeOpen && !isAfterClose)
  );
  const hasSubmitted = submittedAttempts.length > 0;
  const canReview = Boolean(exam.allowReview && hasSubmitted);

  return {
    status,
    attemptsUsed,
    inProgressAttemptId: activeAttempt ? activeAttempt._id : null,
    bestScore,
    bestAttemptId,
    latestAttemptId: latestSubmitted ? latestSubmitted._id : null,
    hasSubmitted,
    canStart,
    canReview,
    notOpenedYet: isBeforeOpen,
    attempts: sorted.map((a) => formatAttemptSummary(a, exam)),
  };
}

