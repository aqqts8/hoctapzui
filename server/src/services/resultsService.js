import { Class } from '../models/Class.js';
import { Exam } from '../models/Exam.js';
import { Submission } from '../models/Submission.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/errors.js';
import { toPlainObject } from '../utils/sanitize.js';
import { buildCsv, formatDurationVi, formatVietnamDateTime } from '../utils/csv.js';
import {
  autoFinalizeIfExpired,
  evaluateQuestionScore,
  formatAttemptSummary,
  getQuestionPoints,
  hasNonEmptyAnswer,
} from './examEngine.js';

const SCORE_BUCKETS = [
  { label: '0-4.9', match: (s) => s < 5.0 },
  { label: '5.0-6.4', match: (s) => s >= 5.0 && s < 6.5 },
  { label: '6.5-7.9', match: (s) => s >= 6.5 && s < 8.0 },
  { label: '8.0-8.9', match: (s) => s >= 8.0 && s < 9.0 },
  { label: '9.0-10', match: (s) => s >= 9.0 },
];

function buildContentSnippet(raw, maxLen = 140) {
  const clean = String(raw || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 3).trim()}...`;
}

function buildQuestionAnalytics(questions, bestAttempts) {
  const attemptCount = bestAttempts.length;
  const preparedAttempts = bestAttempts.map((att) => ({
    answers: toPlainObject(att.answers),
    manualGrades: toPlainObject(att.manualGrades),
  }));

  const analytics = (questions || []).map((q, idx) => {
    const qId = String(q._id);
    const maxPoints = getQuestionPoints(q);
    let answeredCount = 0;
    let correctCount = 0;
    let wrongCount = 0;
    let earnedRatioSum = 0;

    for (const att of preparedAttempts) {
      const studentAnswer = att.answers[qId];
      if (hasNonEmptyAnswer(q, studentAnswer)) {
        answeredCount += 1;
      }
      const evalRes = evaluateQuestionScore(q, studentAnswer, att.manualGrades[qId]);
      earnedRatioSum += maxPoints > 0 ? evalRes.earnedPoints / maxPoints : 0;
      if (evalRes.isCorrect) {
        correctCount += 1;
      } else {
        wrongCount += 1;
      }
    }

    const correctRate =
      attemptCount > 0 ? Math.round((earnedRatioSum / attemptCount) * 1000) / 10 : 0;

    return {
      questionId: q._id,
      orderIndex: idx + 1,
      questionNumber: idx + 1,
      questionType: q.questionType || 'mcq',
      content: buildContentSnippet(q.content),
      points: maxPoints,
      correctRate,
      attemptCount,
      answeredCount,
      correctCount,
      wrongCount,
    };
  });

  return analytics.sort((a, b) => a.correctRate - b.correctRate || a.orderIndex - b.orderIndex);
}

export async function buildExamResultsData(exam, targetClassId = null) {
  const assignedClasses = await Class.find({ _id: { $in: exam.classIds } })
    .select('_id name subject joinCode students')
    .sort({ name: 1 })
    .lean();

  let selectedClasses = assignedClasses;
  if (targetClassId) {
    const matched = assignedClasses.find((c) => String(c._id) === String(targetClassId));
    if (!matched) {
      throw new AppError(404, 'Lớp học không nằm trong danh sách lớp được giao của đề thi.', 'CLASS_NOT_IN_EXAM');
    }
    selectedClasses = [matched];
  }

  const studentClassMap = new Map();
  for (const cls of selectedClasses) {
    for (const stId of cls.students || []) {
      const idStr = String(stId);
      if (!studentClassMap.has(idStr)) {
        studentClassMap.set(idStr, { classId: cls._id, classNames: [cls.name] });
      } else {
        studentClassMap.get(idStr).classNames.push(cls.name);
      }
    }
  }

  const studentIds = [...studentClassMap.keys()];
  const enrolledIdSet = new Set(studentIds);
  const students = studentIds.length > 0
    ? await User.find({ _id: { $in: studentIds } })
        .select('_id fullName email phone school')
        .lean()
    : [];

  const submissionQuery = targetClassId
    ? { examId: exam._id, studentId: { $in: studentIds } }
    : { examId: exam._id };
  const submissions =
    targetClassId && studentIds.length === 0
      ? []
      : await Submission.find(submissionQuery).sort({ attemptNumber: 1 });

  const now = new Date();
  const submissionsByStudent = new Map();
  const externalUserIdSet = new Set();
  const externalSubmissionsByStudent = new Map();
  const guestAttempts = [];

  for (const sub of submissions) {
    const { attempt: resolved } = await autoFinalizeIfExpired(sub, exam, now);
    if (resolved.isGuest || !resolved.studentId) {
      guestAttempts.push(resolved);
      continue;
    }
    const stId = String(resolved.studentId);
    if (enrolledIdSet.has(stId)) {
      if (!submissionsByStudent.has(stId)) {
        submissionsByStudent.set(stId, []);
      }
      submissionsByStudent.get(stId).push(resolved);
    } else if (!targetClassId) {
      externalUserIdSet.add(stId);
      if (!externalSubmissionsByStudent.has(stId)) {
        externalSubmissionsByStudent.set(stId, []);
      }
      externalSubmissionsByStudent.get(stId).push(resolved);
    }
  }

  const externalStudents =
    externalUserIdSet.size > 0
      ? await User.find({ _id: { $in: [...externalUserIdSet] } })
          .select('_id fullName email phone className school')
          .lean()
      : [];

  const sortedStudents = [...students].sort((a, b) =>
    (a.fullName || '').localeCompare(b.fullName || '', 'vi')
  );

  let submittedCount = 0;
  let inProgressCount = 0;
  let notStartedCount = 0;
  let pendingManualCount = 0;
  const bestScores = [];
  const bestAttempts = [];

  const buildParticipantRow = (studentObj, classId, className, attempts, flags = {}) => {
    const finalized = attempts.filter((a) => a.status !== 'in_progress');
    const active = attempts.find((a) => a.status === 'in_progress');

    let submissionStatus = 'Chưa làm';
    if (finalized.length > 0) {
      submissionStatus = 'Đã nộp';
      submittedCount += 1;
    } else if (active) {
      submissionStatus = 'Đang làm dở';
      inProgressCount += 1;
    } else {
      notStartedCount += 1;
    }

    pendingManualCount += finalized.filter(
      (a) => (a.gradingStatus || 'auto_graded') === 'pending_manual'
    ).length;

    let bestAttempt = null;
    for (const att of finalized) {
      if (!bestAttempt || att.score > bestAttempt.score) {
        bestAttempt = att;
      }
    }

    const bestScore = bestAttempt ? bestAttempt.score : null;
    if (bestScore !== null) {
      bestScores.push(bestScore);
      bestAttempts.push(bestAttempt);
    }

    const rowGradingStatus = finalized.some(
      (a) => (a.gradingStatus || 'auto_graded') === 'pending_manual'
    )
      ? 'pending_manual'
      : bestAttempt?.gradingStatus || 'auto_graded';

    const maxTabSwitchCount = attempts.reduce(
      (maxVal, a) => Math.max(maxVal, a.tabSwitchCount || 0),
      0
    );

    return {
      student: studentObj,
      classId,
      className,
      isGuest: Boolean(flags.isGuest),
      isExternal: Boolean(flags.isExternal),
      submissionStatus,
      gradingStatus: rowGradingStatus,
      bestScore,
      bestAttempt: bestAttempt ? formatAttemptSummary(bestAttempt, exam) : null,
      attemptsCount: attempts.length,
      attempts: attempts.map((a) => formatAttemptSummary(a, exam)),
      maxTabSwitchCount,
    };
  };

  const enrolledRows = sortedStudents.map((st) => {
    const stId = String(st._id);
    const classMeta = studentClassMap.get(stId);
    return buildParticipantRow(
      {
        _id: st._id,
        fullName: st.fullName,
        email: st.email,
        phone: st.phone || '',
        school: st.school || '',
      },
      classMeta?.classId || null,
      classMeta?.classNames.join(', ') || '',
      submissionsByStudent.get(stId) || []
    );
  });

  const externalRows = [...externalStudents]
    .sort((a, b) => (a.fullName || '').localeCompare(b.fullName || '', 'vi'))
    .map((st) =>
      buildParticipantRow(
        {
          _id: st._id,
          fullName: st.fullName,
          email: st.email,
          phone: st.phone || '',
          school: st.school || '',
        },
        null,
        st.className || 'Thí sinh tự do',
        externalSubmissionsByStudent.get(String(st._id)) || [],
        { isExternal: true }
      )
    );

  const guestRows = guestAttempts
    .sort((a, b) => new Date(b.startedAt) - new Date(a.startedAt))
    .map((att) =>
      buildParticipantRow(
        {
          _id: null,
          fullName: att.guestInfo?.fullName || 'Thí sinh tự do',
          email: '',
          phone: '',
          school: att.guestInfo?.school || '',
        },
        null,
        att.guestInfo?.className || 'Thí sinh tự do',
        [att],
        { isGuest: true, isExternal: true }
      )
    );

  const rows = [...enrolledRows, ...externalRows, ...guestRows];

  const averageScore =
    bestScores.length > 0
      ? Math.round((bestScores.reduce((s, v) => s + v, 0) / bestScores.length) * 100) / 100
      : null;
  const highestScore = bestScores.length > 0 ? Math.max(...bestScores) : null;
  const lowestScore = bestScores.length > 0 ? Math.min(...bestScores) : null;

  const scoreDistribution = SCORE_BUCKETS.map((bucket) => ({
    label: bucket.label,
    count: bestScores.filter((score) => bucket.match(score)).length,
  }));
  const questionAnalytics = buildQuestionAnalytics(exam.questions, bestAttempts);

  return {
    exam: {
      _id: exam._id,
      title: exam.title,
      description: exam.description || '',
      durationMinutes: exam.durationMinutes,
      maxAttempts: exam.maxAttempts,
      maxTabSwitches: exam.maxTabSwitches,
      allowReview: Boolean(exam.allowReview),
      isPublic: Boolean(exam.isPublic),
      totalQuestions: exam.questions.length,
      hasEssay: exam.questions.some((q) => (q.questionType || 'mcq') === 'essay'),
      openAt: exam.openAt,
      closeAt: exam.closeAt,
    },
    classes: assignedClasses.map((c) => ({
      _id: c._id,
      name: c.name,
      subject: c.subject || '',
      joinCode: c.joinCode,
      studentsCount: (c.students || []).length,
    })),
    rows,
    summary: {
      totalStudents: rows.length,
      submittedCount,
      inProgressCount,
      notStartedCount,
      pendingManualCount,
      averageScore,
      highestScore,
      lowestScore,
    },
    pendingManualCount,
    scoreDistribution,
    questionAnalytics,
  };
}

export function buildExamResultsCsv(resultsData) {
  const headers = [
    'STT',
    'Họ và tên',
    'Email',
    'Lớp',
    'Trạng thái',
    'Điểm (thang 10)',
    'Số câu đúng',
    'Thời gian làm bài',
    'Số lần thoát trang',
    'Thời điểm nộp',
    'Trường học',
  ];

  const rows = resultsData.rows.map((row, idx) => {
    const best = row.bestAttempt;
    return [
      idx + 1,
      row.student.fullName,
      row.student.email || (row.isGuest ? 'Thí sinh tự do' : ''),
      row.className,
      row.submissionStatus,
      row.bestScore !== null ? row.bestScore.toFixed(2) : '',
      best ? `${best.correctCount}/${best.totalQuestions}` : '',
      best ? formatDurationVi(best.durationSeconds) : '',
      row.attemptsCount > 0 ? row.maxTabSwitchCount : '',
      best?.submittedAt ? formatVietnamDateTime(best.submittedAt) : '',
      row.student.school || '',
    ];
  });

  return buildCsv(headers, rows);
}

export async function buildClassGradebookCsv(cls) {
  const studentIds = cls.students || [];
  const students = studentIds.length > 0
    ? await User.find({ _id: { $in: studentIds } })
        .select('_id fullName email')
        .lean()
    : [];
  const sortedStudents = [...students].sort((a, b) =>
    (a.fullName || '').localeCompare(b.fullName || '', 'vi')
  );

  const exams = await Exam.find({ classIds: cls._id })
    .select('_id title questions durationMinutes closeAt')
    .sort({ createdAt: 1 });

  const examIds = exams.map((e) => e._id);
  const submissions =
    studentIds.length > 0 && examIds.length > 0
      ? await Submission.find({
          examId: { $in: examIds },
          studentId: { $in: studentIds },
        })
      : [];

  const examById = new Map(exams.map((e) => [String(e._id), e]));
  const now = new Date();
  const bestScoreMap = new Map(); // `${studentId}:${examId}` -> bestScore

  for (const sub of submissions) {
    const exam = examById.get(String(sub.examId));
    if (!exam) continue;
    const { attempt: resolved } = await autoFinalizeIfExpired(sub, exam, now);
    if (resolved.status === 'in_progress') continue;
    const key = `${resolved.studentId}:${resolved.examId}`;
    const prev = bestScoreMap.get(key);
    if (prev === undefined || resolved.score > prev) {
      bestScoreMap.set(key, resolved.score);
    }
  }

  const headers = [
    'STT',
    'Họ và tên',
    'Email',
    ...exams.map((e) => e.title),
    'Điểm trung bình',
  ];

  const rows = sortedStudents.map((st, idx) => {
    const scores = [];
    const examCells = exams.map((e) => {
      const val = bestScoreMap.get(`${st._id}:${e._id}`);
      if (val !== undefined) {
        scores.push(val);
        return val.toFixed(2);
      }
      return 'Chưa nộp';
    });
    const avg =
      scores.length > 0
        ? (scores.reduce((s, v) => s + v, 0) / scores.length).toFixed(2)
        : '';

    return [idx + 1, st.fullName, st.email, ...examCells, avg];
  });

  return buildCsv(headers, rows);
}

