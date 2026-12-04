import express from 'express';
import { Exam } from '../models/Exam.js';
import { Submission } from '../models/Submission.js';
import { User } from '../models/User.js';
import {
  authenticate,
  isAttemptExamineeOwner,
  optionalAuthenticate,
  requireRole,
} from '../middleware/auth.js';
import { validateObjectId } from '../middleware/validateObjectId.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { toPlainObject } from '../utils/sanitize.js';
import {
  autoFinalizeIfExpired,
  buildAttemptDetails,
  finalizeAttempt,
  formatAttemptSummary,
  getQuestionPoints,
  gradeSubmission,
  safeNotifyUsers,
} from '../services/examEngine.js';

const router = express.Router();

function sanitizeAnswersInput(rawAnswers, questionMap) {
  if (!rawAnswers || typeof rawAnswers !== 'object' || Array.isArray(rawAnswers)) {
    throw new AppError(400, 'Dữ liệu câu trả lời không hợp lệ.', 'VALIDATION_ERROR');
  }
  const clean = {};
  for (const [qId, choice] of Object.entries(rawAnswers)) {
    const question = questionMap.get(qId);
    if (!question) continue;
    if (choice === null || choice === undefined || choice === '') continue;

    const qType = question.questionType || 'mcq';
    if (qType === 'mcq') {
      const normalized = String(choice).trim().toUpperCase();
      if (!['A', 'B', 'C', 'D'].includes(normalized)) {
        throw new AppError(400, 'Đáp án lựa chọn không hợp lệ.', 'VALIDATION_ERROR');
      }
      clean[qId] = normalized;
    } else if (qType === 'true_false') {
      if (typeof choice !== 'object' || Array.isArray(choice)) {
        throw new AppError(400, 'Đáp án câu hỏi Đúng/Sai không hợp lệ.', 'VALIDATION_ERROR');
      }
      const subClean = {};
      for (const key of ['a', 'b', 'c', 'd']) {
        const val = choice[key] ?? choice[key.toUpperCase()];
        if (val === null || val === undefined || val === '') continue;
        if (typeof val !== 'boolean') {
          throw new AppError(400, 'Đáp án ý Đúng/Sai phải là true hoặc false.', 'VALIDATION_ERROR');
        }
        subClean[key] = val;
      }
      if (Object.keys(subClean).length > 0) {
        clean[qId] = subClean;
      }
    } else if (qType === 'short_answer') {
      if (typeof choice !== 'string' && typeof choice !== 'number') {
        throw new AppError(400, 'Đáp án trả lời ngắn không hợp lệ.', 'VALIDATION_ERROR');
      }
      const text = String(choice).slice(0, 500);
      if (text.trim()) {
        clean[qId] = text;
      }
    } else if (qType === 'essay') {
      if (typeof choice === 'string') {
        const text = choice.slice(0, 20000);
        if (text.trim()) {
          clean[qId] = { text, imageUrl: '' };
        }
      } else if (typeof choice === 'object' && !Array.isArray(choice)) {
        const text = typeof choice.text === 'string' ? choice.text.slice(0, 20000) : '';
        const imageUrl =
          typeof choice.imageUrl === 'string' ? choice.imageUrl.trim().slice(0, 1000) : '';
        if (imageUrl && !/^(\/|https?:\/\/)/i.test(imageUrl)) {
          throw new AppError(400, 'Đường dẫn ảnh bài làm tự luận không hợp lệ.', 'VALIDATION_ERROR');
        }
        if (text.trim() || imageUrl) {
          clean[qId] = { text, imageUrl };
        }
      } else {
        throw new AppError(400, 'Dữ liệu bài làm tự luận không hợp lệ.', 'VALIDATION_ERROR');
      }
    }
  }
  return clean;
}

function sanitizeFlaggedInput(rawFlagged, validQuestionIds) {
  if (!Array.isArray(rawFlagged)) {
    throw new AppError(400, 'Danh sách câu hỏi đánh dấu không hợp lệ.', 'VALIDATION_ERROR');
  }
  const unique = new Set();
  for (const item of rawFlagged) {
    const id = String(item);
    if (validQuestionIds.has(id)) {
      unique.add(id);
    }
  }
  return [...unique];
}

async function loadAttemptAndExam(attemptId) {
  const attempt = await Submission.findById(attemptId);
  if (!attempt) {
    throw new AppError(404, 'Không tìm thấy lượt làm bài.', 'ATTEMPT_NOT_FOUND');
  }
  const exam = await Exam.findById(attempt.examId);
  if (!exam) {
    throw new AppError(404, 'Không tìm thấy bài kiểm tra tương ứng.', 'EXAM_NOT_FOUND');
  }
  return { attempt, exam };
}

function assertAttemptExamineeAccess(req, attempt, exam, forbiddenMessage) {
  if (!req.user && !req.guestAttempt) {
    throw new AppError(401, 'Vui lòng đăng nhập để tiếp tục.', 'UNAUTHORIZED');
  }
  if (!isAttemptExamineeOwner(req, attempt, exam)) {
    throw new AppError(403, forbiddenMessage, 'FORBIDDEN');
  }
}

function buildTeacherStudentInfo(attempt, userRecord = null) {
  if (attempt.isGuest || !attempt.studentId) {
    return {
      _id: null,
      fullName: attempt.guestInfo?.fullName || 'Thí sinh tự do',
      email: '',
      className: attempt.guestInfo?.className || '',
      school: attempt.guestInfo?.school || '',
      isGuest: true,
    };
  }
  if (!userRecord) return null;
  return {
    _id: userRecord._id,
    fullName: userRecord.fullName,
    email: userRecord.email,
    school: userRecord.school || '',
    isGuest: false,
  };
}

router.patch(
  '/:attemptId/progress',
  optionalAuthenticate,
  validateObjectId('attemptId'),
  asyncHandler(async (req, res) => {
    const { attempt, exam } = await loadAttemptAndExam(req.params.attemptId);
    assertAttemptExamineeAccess(req, attempt, exam, 'Bạn không có quyền cập nhật lượt làm bài này.');

    if (attempt.status !== 'in_progress') {
      return res.status(409).json({
        message: 'Bài làm đã được nộp trước đó.',
        code: 'ALREADY_SUBMITTED',
        autoSubmitted: attempt.status === 'auto_submitted',
        attempt: formatAttemptSummary(attempt, exam),
      });
    }

    const now = new Date();
    const { expired, attempt: resolved } = await autoFinalizeIfExpired(attempt, exam, now);
    if (expired) {
      return res.status(409).json({
        message: 'Đã hết thời gian làm bài, hệ thống đã tự động nộp bài của bạn.',
        code: 'ATTEMPT_EXPIRED',
        autoSubmitted: true,
        attempt: formatAttemptSummary(resolved, exam),
      });
    }

    const questionMap = new Map(exam.questions.map((q) => [String(q._id), q]));
    const validQuestionIds = new Set(questionMap.keys());
    const updateSet = {};

    if (req.body?.answers !== undefined) {
      updateSet.answers = sanitizeAnswersInput(req.body.answers, questionMap);
    }
    if (req.body?.flaggedQuestions !== undefined) {
      updateSet.flaggedQuestions = sanitizeFlaggedInput(req.body.flaggedQuestions, validQuestionIds);
    }

    if (Object.keys(updateSet).length > 0) {
      await Submission.findOneAndUpdate(
        { _id: attempt._id, status: 'in_progress' },
        { $set: updateSet }
      );
    }

    const savedAt = new Date();
    return res.status(200).json({
      savedAt,
      serverNow: savedAt,
      effectiveDeadline: attempt.effectiveDeadline,
    });
  })
);

router.post(
  '/:attemptId/tab-switch',
  optionalAuthenticate,
  validateObjectId('attemptId'),
  asyncHandler(async (req, res) => {
    const { attempt, exam } = await loadAttemptAndExam(req.params.attemptId);
    assertAttemptExamineeAccess(req, attempt, exam, 'Bạn không có quyền thao tác trên lượt làm bài này.');

    if (attempt.status !== 'in_progress') {
      return res.status(200).json({
        alreadySubmitted: true,
        autoSubmitted: attempt.status === 'auto_submitted',
        tabSwitchCount: attempt.tabSwitchCount,
        maxTabSwitches: exam.maxTabSwitches,
        attempt: formatAttemptSummary(attempt, exam),
      });
    }

    const now = new Date();
    const { expired, attempt: resolved } = await autoFinalizeIfExpired(attempt, exam, now);
    if (expired) {
      return res.status(200).json({
        autoSubmitted: true,
        tabSwitchCount: resolved.tabSwitchCount,
        maxTabSwitches: exam.maxTabSwitches,
        attempt: formatAttemptSummary(resolved, exam),
      });
    }

    // Server-side 1500ms deduplication window (e.g. simultaneous blur + visibilitychange)
    if (
      attempt.lastTabSwitchAt &&
      now.getTime() - new Date(attempt.lastTabSwitchAt).getTime() < 1500
    ) {
      return res.status(200).json({
        autoSubmitted: false,
        deduplicated: true,
        tabSwitchCount: attempt.tabSwitchCount,
        maxTabSwitches: exam.maxTabSwitches,
      });
    }

    const reason = String(req.body?.reason || 'visibilitychange').trim().slice(0, 100);
    const updated = await Submission.findOneAndUpdate(
      { _id: attempt._id, status: 'in_progress' },
      {
        $inc: { tabSwitchCount: 1 },
        $set: { lastTabSwitchAt: now },
        $push: { tabSwitchLogs: { timestamp: now, reason } },
      },
      { new: true }
    );

    if (!updated) {
      const current = await Submission.findById(attempt._id);
      return res.status(200).json({
        alreadySubmitted: true,
        autoSubmitted: current.status === 'auto_submitted',
        tabSwitchCount: current.tabSwitchCount,
        maxTabSwitches: exam.maxTabSwitches,
        attempt: formatAttemptSummary(current, exam),
      });
    }

    if (exam.maxTabSwitches >= 1 && updated.tabSwitchCount > exam.maxTabSwitches) {
      const finalized = await finalizeAttempt(updated, exam, {
        status: 'auto_submitted',
        autoSubmitReason: 'tab_switch_limit',
        now,
      });

      return res.status(200).json({
        autoSubmitted: true,
        tabSwitchCount: finalized.tabSwitchCount,
        maxTabSwitches: exam.maxTabSwitches,
        attempt: formatAttemptSummary(finalized, exam),
      });
    }

    return res.status(200).json({
      autoSubmitted: false,
      tabSwitchCount: updated.tabSwitchCount,
      maxTabSwitches: exam.maxTabSwitches,
    });
  })
);

router.post(
  '/:attemptId/submit',
  optionalAuthenticate,
  validateObjectId('attemptId'),
  asyncHandler(async (req, res) => {
    const { attempt, exam } = await loadAttemptAndExam(req.params.attemptId);
    assertAttemptExamineeAccess(req, attempt, exam, 'Bạn không có quyền nộp lượt làm bài này.');

    if (attempt.status !== 'in_progress') {
      return res.status(200).json({
        attempt: formatAttemptSummary(attempt, exam),
        ...(exam.allowReview ? { details: buildAttemptDetails(attempt, exam) } : {}),
        message: 'Bài kiểm tra đã được nộp trước đó.',
      });
    }

    const now = new Date();
    const isTimedOut = now.getTime() >= new Date(attempt.effectiveDeadline).getTime();

    let answersOverride;
    let flaggedOverride;
    if (!isTimedOut) {
      const questionMap = new Map(exam.questions.map((q) => [String(q._id), q]));
      const validQuestionIds = new Set(questionMap.keys());
      if (req.body?.answers !== undefined) {
        answersOverride = sanitizeAnswersInput(req.body.answers, questionMap);
      }
      if (req.body?.flaggedQuestions !== undefined) {
        flaggedOverride = sanitizeFlaggedInput(req.body.flaggedQuestions, validQuestionIds);
      }
    }

    const finalized = await finalizeAttempt(attempt, exam, {
      status: isTimedOut ? 'auto_submitted' : 'submitted',
      autoSubmitReason: isTimedOut ? 'timeout' : null,
      now,
      answersOverride,
      flaggedOverride,
    });

    return res.status(200).json({
      attempt: formatAttemptSummary(finalized, exam),
      ...(exam.allowReview ? { details: buildAttemptDetails(finalized, exam) } : {}),
      message: isTimedOut
        ? 'Đã hết thời gian làm bài, hệ thống đã tự động nộp bài của bạn.'
        : 'Nộp bài thành công.',
    });
  })
);

router.get(
  '/:attemptId/result',
  optionalAuthenticate,
  validateObjectId('attemptId'),
  asyncHandler(async (req, res) => {
    if (!req.user && !req.guestAttempt) {
      throw new AppError(401, 'Vui lòng đăng nhập để tiếp tục.', 'UNAUTHORIZED');
    }
    const { attempt, exam } = await loadAttemptAndExam(req.params.attemptId);

    const isStudentOwner = isAttemptExamineeOwner(req, attempt, exam);
    const isTeacherOwner =
      req.user?.role === 'teacher' && exam.teacherId.equals(req.user._id);

    if (!isStudentOwner && !isTeacherOwner) {
      throw new AppError(403, 'Bạn không có quyền xem kết quả lượt làm bài này.', 'FORBIDDEN');
    }

    const now = new Date();
    const { attempt: resolved } = await autoFinalizeIfExpired(attempt, exam, now);

    if (resolved.status === 'in_progress' && isStudentOwner) {
      throw new AppError(400, 'Bài làm đang diễn ra, chưa thể xem kết quả.', 'ATTEMPT_IN_PROGRESS');
    }

    let studentInfo = null;
    if (isTeacherOwner) {
      const st = resolved.studentId
        ? await User.findById(resolved.studentId).select('_id fullName email school').lean()
        : null;
      studentInfo = buildTeacherStudentInfo(resolved, st);
    }

    const canSeeDetails =
      isTeacherOwner || (Boolean(exam.allowReview) && resolved.status !== 'in_progress');

    return res.status(200).json({
      attempt: {
        ...formatAttemptSummary(resolved, exam),
        ...(studentInfo ? { student: studentInfo } : {}),
      },
      ...(canSeeDetails ? { details: buildAttemptDetails(resolved, exam) } : {}),
    });
  })
);

router.patch(
  '/:id/manual-grade',
  authenticate,
  requireRole('teacher'),
  validateObjectId('id'),
  asyncHandler(async (req, res) => {
    const { attempt, exam } = await loadAttemptAndExam(req.params.id);
    if (!exam.teacherId.equals(req.user._id)) {
      throw new AppError(403, 'Bạn không có quyền chấm điểm lượt làm bài này.', 'FORBIDDEN');
    }
    if (attempt.status === 'in_progress') {
      throw new AppError(400, 'Học sinh chưa nộp bài, chưa thể chấm điểm tự luận.', 'ATTEMPT_IN_PROGRESS');
    }

    const gradesInput = req.body?.grades;
    if (!gradesInput || typeof gradesInput !== 'object' || Array.isArray(gradesInput)) {
      throw new AppError(400, 'Dữ liệu chấm điểm tự luận không hợp lệ.', 'VALIDATION_ERROR');
    }

    const entries = Object.entries(gradesInput);
    if (entries.length === 0) {
      throw new AppError(400, 'Vui lòng nhập điểm cho ít nhất 1 câu tự luận.', 'VALIDATION_ERROR');
    }

    const questionMap = new Map(exam.questions.map((q) => [String(q._id), q]));
    const nextManualGrades = { ...toPlainObject(attempt.manualGrades) };
    const gradedAt = new Date();

    for (const [qId, entry] of entries) {
      const question = questionMap.get(qId);
      if (!question) {
        throw new AppError(400, 'Câu hỏi không thuộc đề kiểm tra này.', 'VALIDATION_ERROR');
      }
      if ((question.questionType || 'mcq') !== 'essay') {
        throw new AppError(400, 'Chỉ hỗ trợ chấm thủ công cho câu hỏi tự luận.', 'VALIDATION_ERROR');
      }
      const maxPoints = getQuestionPoints(question);
      const earnedPoints = Number(entry?.earnedPoints);
      if (!Number.isFinite(earnedPoints) || earnedPoints < 0 || earnedPoints > maxPoints) {
        throw new AppError(
          400,
          `Điểm chấm phải nằm trong khoảng từ 0 đến ${maxPoints}.`,
          'VALIDATION_ERROR'
        );
      }

      nextManualGrades[qId] = {
        earnedPoints: Math.round(earnedPoints * 100) / 100,
        maxPoints,
        feedback: String(entry?.feedback || '').trim().slice(0, 2000),
        gradedAt,
        gradedBy: req.user._id,
      };
    }

    const graded = gradeSubmission(exam.questions, attempt.answers, nextManualGrades);

    attempt.manualGrades = nextManualGrades;
    attempt.markModified('manualGrades');
    attempt.correctCount = graded.correctCount;
    attempt.totalQuestions = graded.totalQuestions;
    attempt.score = graded.score;
    attempt.autoScore = graded.autoScore;
    attempt.maxScore = graded.maxScore;
    attempt.gradingStatus = graded.gradingStatus === 'auto_graded' ? 'graded' : graded.gradingStatus;
    await attempt.save();

    if (attempt.studentId) {
      await safeNotifyUsers({
        userIds: [attempt.studentId],
        type: 'exam_graded',
        title: `Bài thi "${exam.title}" đã được chấm điểm`,
        message: `Giáo viên đã chấm phần tự luận. Điểm tổng kết: ${attempt.score}/10.`,
        link: `/student/attempts/${attempt._id}/result`,
        metadata: { examId: exam._id, attemptId: attempt._id },
      });
    }

    const st = attempt.studentId
      ? await User.findById(attempt.studentId).select('_id fullName email school').lean()
      : null;
    const studentInfo = buildTeacherStudentInfo(attempt, st);

    return res.status(200).json({
      attempt: {
        ...formatAttemptSummary(attempt, exam),
        ...(studentInfo ? { student: studentInfo } : {}),
      },
      details: buildAttemptDetails(attempt, exam),
      message: 'Đã lưu điểm chấm tự luận.',
    });
  })
);

export default router;

