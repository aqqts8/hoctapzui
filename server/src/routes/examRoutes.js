import express from 'express';
import { Class } from '../models/Class.js';
import { Exam, EXAM_STATUS_VALUES } from '../models/Exam.js';
import { Submission } from '../models/Submission.js';
import {
  authenticate,
  extractGuestAttemptToken,
  optionalAuthenticate,
  requireRole,
  signGuestAttemptToken,
} from '../middleware/auth.js';
import { validateObjectId } from '../middleware/validateObjectId.js';
import { parseQuestionsText } from '../utils/questionParser.js';
import { validateAndNormalizeQuestions } from '../utils/questionValidation.js';
import { THPT_GRADES, THPT_SUBJECTS, normalizeThptGrade } from '../constants/thpt.js';
import { resolveTeacherClassIds } from '../utils/classAccess.js';
import { escapeRegex, isValidObjectId } from '../utils/sanitize.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { detectDuplicates } from '../services/duplicateDetector.js';
import {
  autoFinalizeIfExpired,
  buildAttemptSnapshot,
  computeEffectiveDeadline,
  computeStudentExamSummary,
  formatActiveAttemptPayload,
  getQuestionPoints,
  safeNotifyUsers,
} from '../services/examEngine.js';
import { buildExamResultsCsv, buildExamResultsData } from '../services/resultsService.js';

const router = express.Router();

async function notifyAssignedStudents(classIds, exam) {
  if (!Array.isArray(classIds) || classIds.length === 0) return;
  const classes = await Class.find({ _id: { $in: classIds } }).select('students').lean();
  const studentSet = new Set();
  for (const cls of classes) {
    for (const stId of cls.students || []) {
      studentSet.add(String(stId));
    }
  }
  const userIds = [...studentSet];
  if (userIds.length === 0) return;

  await safeNotifyUsers({
    userIds,
    type: 'exam_assigned',
    title: `Bài kiểm tra mới: ${exam.title}`,
    message: `Giáo viên vừa giao bài kiểm tra "${exam.title}" (${exam.durationMinutes} phút).`,
    link: '/student/exams',
    metadata: { examId: exam._id, classIds },
  });
}

function parseOptionalDate(val, label) {
  if (val === undefined || val === null || val === '') return null;
  const date = new Date(val);
  if (Number.isNaN(date.getTime())) {
    throw new AppError(400, `${label} không đúng định dạng ngày giờ.`, 'VALIDATION_ERROR');
  }
  return date;
}

function normalizeQuestionsForCompare(questions) {
  return (questions || []).map((q) => {
    const questionType = q.questionType || 'mcq';
    const opts = [...(q.options || [])]
      .map((o) => ({
        key: String(o.key || '').trim().toUpperCase(),
        text: String(o.text || '').trim(),
      }))
      .sort((a, b) => a.key.localeCompare(b.key));
    const subs = [...(q.subQuestions || [])]
      .map((s) => ({
        key: String(s.key || '').trim().toLowerCase(),
        text: String(s.text || '').trim(),
        isTrue: Boolean(s.isTrue),
      }))
      .sort((a, b) => a.key.localeCompare(b.key));
    const media = q.media?.url
      ? {
          type: String(q.media.type || '').trim(),
          url: String(q.media.url || '').trim(),
        }
      : null;

    return {
      questionType,
      points: getQuestionPoints(q),
      media,
      content: String(q.content || '').trim(),
      options: questionType === 'mcq' ? opts : [],
      correctAnswer: questionType === 'mcq' ? String(q.correctAnswer || '').trim().toUpperCase() : null,
      subQuestions: questionType === 'true_false' ? subs : [],
      correctText: questionType === 'short_answer' ? String(q.correctText || '').trim() : '',
      acceptedAnswers:
        questionType === 'short_answer' && Array.isArray(q.acceptedAnswers)
          ? q.acceptedAnswers.map((a) => String(a || '').trim()).filter(Boolean)
          : [],
      sampleAnswer: questionType === 'essay' ? String(q.sampleAnswer || '').trim() : '',
      explanation: String(q.explanation || '').trim(),
    };
  });
}

function areQuestionsIdentical(existingQuestions, incomingQuestions) {
  if (!Array.isArray(incomingQuestions)) return false;
  if (existingQuestions.length !== incomingQuestions.length) return false;
  const left = normalizeQuestionsForCompare(existingQuestions);
  const right = normalizeQuestionsForCompare(incomingQuestions);
  return JSON.stringify(left) === JSON.stringify(right);
}

function parseExamSettings(body, existing = null) {
  const title = String(body?.title ?? existing?.title ?? '').trim();
  if (!title) {
    throw new AppError(400, 'Vui lòng nhập tiêu đề bài kiểm tra.', 'VALIDATION_ERROR');
  }

  const description =
    body?.description !== undefined
      ? String(body.description).trim()
      : existing?.description || '';
  const subject =
    body?.subject !== undefined ? String(body.subject).trim() : existing?.subject || '';
  const grade =
    body?.grade !== undefined
      ? normalizeThptGrade(body.grade, '')
      : existing?.grade || '';

  const durationMinutes = Number(body?.durationMinutes ?? existing?.durationMinutes);
  if (!Number.isFinite(durationMinutes) || durationMinutes < 1 || durationMinutes > 300) {
    throw new AppError(400, 'Thời gian làm bài phải từ 1 đến 300 phút.', 'VALIDATION_ERROR');
  }

  const openAt =
    body?.openAt !== undefined
      ? parseOptionalDate(body.openAt, 'Thời gian mở đề')
      : existing?.openAt || null;
  const closeAt =
    body?.closeAt !== undefined
      ? parseOptionalDate(body.closeAt, 'Thời gian đóng đề')
      : existing?.closeAt || null;

  if (openAt && closeAt && closeAt.getTime() <= openAt.getTime()) {
    throw new AppError(400, 'Thời gian đóng đề phải sau thời gian mở đề.', 'VALIDATION_ERROR');
  }

  const maxAttempts = Number(body?.maxAttempts ?? existing?.maxAttempts ?? 1);
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 100) {
    throw new AppError(400, 'Số lượt làm bài phải là số nguyên từ 1 đến 100.', 'VALIDATION_ERROR');
  }

  const maxTabSwitches = Number(body?.maxTabSwitches ?? existing?.maxTabSwitches ?? 0);
  if (!Number.isInteger(maxTabSwitches) || maxTabSwitches < 0 || maxTabSwitches > 100) {
    throw new AppError(400, 'Giới hạn thoát trang phải là số nguyên từ 0 đến 100.', 'VALIDATION_ERROR');
  }

  return {
    title,
    description,
    subject,
    grade,
    durationMinutes: Math.round(durationMinutes),
    openAt,
    closeAt,
    maxAttempts,
    maxTabSwitches,
    shuffleQuestions:
      body?.shuffleQuestions !== undefined
        ? Boolean(body.shuffleQuestions)
        : Boolean(existing?.shuffleQuestions),
    shuffleOptions:
      body?.shuffleOptions !== undefined
        ? Boolean(body.shuffleOptions)
        : Boolean(existing?.shuffleOptions),
    allowReview:
      body?.allowReview !== undefined
        ? Boolean(body.allowReview)
        : existing
          ? Boolean(existing.allowReview)
          : true,
    requireFullscreen:
      body?.requireFullscreen !== undefined
        ? Boolean(body.requireFullscreen)
        : existing
          ? existing.requireFullscreen !== false
          : true,
    isPublic:
      body?.isPublic !== undefined
        ? Boolean(body.isPublic)
        : Boolean(existing?.isPublic),
  };
}

function parseGuestInfo(body) {
  const raw =
    body?.guestInfo && typeof body.guestInfo === 'object' && !Array.isArray(body.guestInfo)
      ? body.guestInfo
      : body;
  const fullName = String(raw?.fullName ?? '').trim().slice(0, 120);
  const className = String(raw?.className ?? '').trim().slice(0, 80);
  const school = String(raw?.school ?? '').trim().slice(0, 160);

  if (fullName.length < 2) {
    throw new AppError(400, 'Vui lòng nhập họ và tên (tối thiểu 2 ký tự).', 'VALIDATION_ERROR');
  }
  if (className.length < 1) {
    throw new AppError(400, 'Vui lòng nhập tên lớp học.', 'VALIDATION_ERROR');
  }
  if (school.length < 2) {
    throw new AppError(400, 'Vui lòng nhập tên trường học (tối thiểu 2 ký tự).', 'VALIDATION_ERROR');
  }

  return { fullName, className, school };
}

function formatExamForTeacherList(exam, statsMap) {
  const stats = statsMap.get(String(exam._id)) || { total: 0, submitted: 0 };
  const classes = (exam.classIds || []).map((c) => ({
    _id: c._id,
    name: c.name,
    subject: c.subject || '',
    joinCode: c.joinCode,
  }));

  return {
    _id: exam._id,
    title: exam.title,
    description: exam.description || '',
    subject: exam.subject || '',
    grade: exam.grade || '',
    teacherId: exam.teacherId,
    author: exam.author || exam.teacherId,
    status: exam.status || 'private',
    submittedForReviewAt: exam.submittedForReviewAt || null,
    reviewedBy: exam.reviewedBy || null,
    reviewedAt: exam.reviewedAt || null,
    rejectionReason: exam.rejectionReason || '',
    duplicateReport: exam.duplicateReport || null,
    classIds: classes.map((c) => c._id),
    classes,
    durationMinutes: exam.durationMinutes,
    openAt: exam.openAt,
    closeAt: exam.closeAt,
    maxAttempts: exam.maxAttempts,
    maxTabSwitches: exam.maxTabSwitches,
    shuffleQuestions: Boolean(exam.shuffleQuestions),
    shuffleOptions: Boolean(exam.shuffleOptions),
    allowReview: Boolean(exam.allowReview),
    requireFullscreen: exam.requireFullscreen !== false,
    isPublic: Boolean(exam.isPublic),
    totalQuestions: exam.questionsCount ?? exam.questions?.length ?? 0,
    questionsCount: exam.questionsCount ?? exam.questions?.length ?? 0,
    hasAttempts: stats.total > 0,
    attemptsCount: stats.total,
    submittedCount: stats.submitted,
    createdAt: exam.createdAt,
    updatedAt: exam.updatedAt,
  };
}

function formatTeacherSingleExam(exam, hasAttempts = false) {
  const examObj = typeof exam.toJSON === 'function' ? exam.toJSON() : { ...exam };
  return {
    ...examObj,
    status: examObj.status || 'private',
    isPublic: Boolean(examObj.isPublic),
    author: examObj.author || examObj.teacherId,
    classes: exam.classIds,
    classIds: (exam.classIds || []).map((c) => (typeof c === 'object' ? c._id : c)),
    totalQuestions: exam.questions?.length ?? 0,
    questionsCount: exam.questions?.length ?? 0,
    hasAttempts,
  };
}

function formatExamMetadataForStudent(exam, enrolledClasses, studentAttempts, now) {
  const enrolledClassMap = new Map(enrolledClasses.map((c) => [String(c._id), c]));
  const matchingClasses = (exam.classIds || [])
    .map((id) => enrolledClassMap.get(String(id._id || id)))
    .filter(Boolean)
    .map((c) => ({
      _id: c._id,
      name: c.name,
      subject: c.subject || '',
      joinCode: c.joinCode,
    }));

  const summary = computeStudentExamSummary(exam, studentAttempts, now);

  // CRITICAL ANTI-LEAK: Explicitly construct response with ZERO questions, correctAnswer, or explanation
  return {
    _id: exam._id,
    title: exam.title,
    description: exam.description || '',
    subject: exam.subject || '',
    grade: exam.grade || '',
    classIds: matchingClasses.map((c) => c._id),
    classes: matchingClasses,
    durationMinutes: exam.durationMinutes,
    openAt: exam.openAt,
    closeAt: exam.closeAt,
    maxAttempts: exam.maxAttempts,
    maxTabSwitches: exam.maxTabSwitches,
    shuffleQuestions: Boolean(exam.shuffleQuestions),
    shuffleOptions: Boolean(exam.shuffleOptions),
    allowReview: Boolean(exam.allowReview),
    requireFullscreen: exam.requireFullscreen !== false,
    isPublic: Boolean(exam.isPublic),
    isExternalPublic: matchingClasses.length === 0 && Boolean(exam.isPublic),
    totalQuestions: Array.isArray(exam.questions) ? exam.questions.length : 0,
    serverNow: now,
    ...summary,
    createdAt: exam.createdAt,
    updatedAt: exam.updatedAt,
  };
}

router.post(
  '/parse-text',
  authenticate,
  requireRole('teacher'),
  asyncHandler(async (req, res) => {
    if (typeof req.body?.rawText !== 'string') {
      throw new AppError(400, 'Vui lòng gửi trường rawText dạng chuỗi.', 'VALIDATION_ERROR');
    }
    const parsed = parseQuestionsText(req.body.rawText);
    return res.status(200).json(parsed);
  })
);

router.post(
  '/check-duplicates',
  authenticate,
  requireRole('teacher', 'admin'),
  asyncHandler(async (req, res) => {
    const questions = Array.isArray(req.body?.questions) ? req.body.questions : null;
    if (!questions || questions.length === 0) {
      throw new AppError(400, 'Vui lòng cung cấp danh sách câu hỏi để kiểm tra trùng lặp.', 'VALIDATION_ERROR');
    }
    const subject = String(req.body?.subject || '').trim();
    const excludeExamId = isValidObjectId(req.body?.examId) ? req.body.examId : null;
    const report = await detectDuplicates({ questions, subject, excludeExamId });
    return res.status(200).json({ report });
  })
);

router.get(
  '/public',
  optionalAuthenticate,
  asyncHandler(async (req, res) => {
    const { subject, grade, search } = req.query;
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 24));
    const skip = (page - 1) * limit;

    const conditions = [{ isPublic: true }];
    if (subject && subject !== 'all') {
      conditions.push({ subject: String(subject).trim() });
    }
    if (grade && grade !== 'all') {
      conditions.push({ grade: String(grade).trim() });
    }
    if (search && String(search).trim()) {
      const rx = new RegExp(escapeRegex(String(search).trim()), 'i');
      conditions.push({ $or: [{ title: rx }, { description: rx }, { subject: rx }, { grade: rx }] });
    }
    const filter = conditions.length === 1 ? conditions[0] : { $and: conditions };

    const [exams, total] = await Promise.all([
      Exam.find(filter)
        .select('-questions')
        .populate('teacherId', '_id fullName school')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Exam.countDocuments(filter),
    ]);

    const examIds = exams.map((e) => e._id);
    const [questionCounts, submissionStats, studentSubs] = await Promise.all([
      examIds.length > 0
        ? Exam.aggregate([
            { $match: { _id: { $in: examIds } } },
            { $project: { count: { $size: '$questions' } } },
          ])
        : [],
      examIds.length > 0
        ? Submission.aggregate([
            { $match: { examId: { $in: examIds }, status: { $ne: 'in_progress' } } },
            { $group: { _id: '$examId', submittedCount: { $sum: 1 } } },
          ])
        : [],
      examIds.length > 0 && req.user?.role === 'student'
        ? Submission.find({ examId: { $in: examIds }, studentId: req.user._id }).sort({ attemptNumber: 1 })
        : [],
    ]);

    const qCountMap = new Map(questionCounts.map((r) => [String(r._id), r.count]));
    const subCountMap = new Map(submissionStats.map((r) => [String(r._id), r.submittedCount]));
    const now = new Date();
    const examById = new Map(exams.map((e) => [String(e._id), e]));
    const attemptsByExam = new Map();

    for (const sub of studentSubs) {
      const exam = examById.get(String(sub.examId));
      if (!exam) continue;
      const { attempt: resolved } = await autoFinalizeIfExpired(
        sub,
        { ...exam, questions: new Array(qCountMap.get(String(exam._id)) || 0) },
        now
      );
      const key = String(resolved.examId);
      if (!attemptsByExam.has(key)) attemptsByExam.set(key, []);
      attemptsByExam.get(key).push(resolved);
    }

    const formatted = exams.map((e) => {
      const isBeforeOpen = Boolean(e.openAt && now.getTime() < new Date(e.openAt).getTime());
      const isAfterClose = Boolean(e.closeAt && now.getTime() >= new Date(e.closeAt).getTime());
      const studentAttempts = attemptsByExam.get(String(e._id)) || [];
      const studentSummary =
        req.user?.role === 'student'
          ? computeStudentExamSummary(e, studentAttempts, now)
          : {
              status: isAfterClose ? 'Đã hết hạn' : 'Sẵn sàng',
              attemptsUsed: 0,
              inProgressAttemptId: null,
              bestScore: null,
              bestAttemptId: null,
              latestAttemptId: null,
              hasSubmitted: false,
              canStart: !isBeforeOpen && !isAfterClose,
              canReview: false,
              notOpenedYet: isBeforeOpen,
              attempts: [],
            };

      return {
        _id: e._id,
        title: e.title,
        description: e.description || '',
        subject: e.subject || '',
        grade: e.grade || '',
        durationMinutes: e.durationMinutes,
        openAt: e.openAt,
        closeAt: e.closeAt,
        maxAttempts: e.maxAttempts,
        maxTabSwitches: e.maxTabSwitches,
        shuffleQuestions: Boolean(e.shuffleQuestions),
        shuffleOptions: Boolean(e.shuffleOptions),
        allowReview: Boolean(e.allowReview),
        requireFullscreen: e.requireFullscreen !== false,
        isPublic: true,
        totalQuestions: qCountMap.get(String(e._id)) || 0,
        submittedCount: subCountMap.get(String(e._id)) || 0,
        teacher: e.teacherId
          ? {
              _id: e.teacherId._id,
              fullName: e.teacherId.fullName,
              school: e.teacherId.school || '',
            }
          : null,
        serverNow: now,
        isClosed: isAfterClose,
        ...studentSummary,
        createdAt: e.createdAt,
      };
    });

    return res.status(200).json({
      exams: formatted,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
      meta: {
        subjects: THPT_SUBJECTS,
        grades: THPT_GRADES,
      },
    });
  })
);

router.get(
  '/bank',
  authenticate,
  requireRole('teacher', 'admin'),
  asyncHandler(async (req, res) => {
    const { subject, grade, search } = req.query;
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
    const skip = (page - 1) * limit;

    const conditions = [{ status: 'approved' }];
    if (subject && subject !== 'all') {
      conditions.push({ subject: String(subject).trim() });
    }
    if (grade && grade !== 'all') {
      conditions.push({ grade: String(grade).trim() });
    }
    if (search && String(search).trim()) {
      const rx = new RegExp(escapeRegex(String(search).trim()), 'i');
      conditions.push({ $or: [{ title: rx }, { description: rx }, { subject: rx }] });
    }
    const filter = conditions.length === 1 ? conditions[0] : { $and: conditions };

    const [exams, total, totalApproved, subjectCounts] = await Promise.all([
      Exam.find(filter)
        .select('-questions')
        .populate('author', '_id fullName school')
        .populate('teacherId', '_id fullName school')
        .sort({ reviewedAt: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Exam.countDocuments(filter),
      Exam.countDocuments({ status: 'approved' }),
      Exam.aggregate([
        { $match: { status: 'approved' } },
        { $group: { _id: '$subject', count: { $sum: 1 } } },
      ]),
    ]);

    const examIds = exams.map((e) => e._id);
    const questionCounts =
      examIds.length > 0
        ? await Exam.aggregate([
            { $match: { _id: { $in: examIds } } },
            { $project: { count: { $size: '$questions' } } },
          ])
        : [];
    const qCountMap = new Map(questionCounts.map((r) => [String(r._id), r.count]));
    const bySubject = {};
    for (const row of subjectCounts) {
      if (row._id) bySubject[row._id] = row.count;
    }

    return res.status(200).json({
      exams: exams.map((e) => {
        const authorObj = e.author?.fullName ? e.author : e.teacherId?.fullName ? e.teacherId : null;
        return {
          _id: e._id,
          title: e.title,
          description: e.description || '',
          subject: e.subject || '',
          grade: e.grade || '',
          durationMinutes: e.durationMinutes,
          questionsCount: qCountMap.get(String(e._id)) || 0,
          author: authorObj
            ? { _id: authorObj._id, fullName: authorObj.fullName, school: authorObj.school || '' }
            : null,
          reviewedAt: e.reviewedAt || null,
          createdAt: e.createdAt,
        };
      }),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
      meta: {
        totalApproved,
        bySubject,
        subjects: THPT_SUBJECTS,
        grades: THPT_GRADES,
      },
    });
  })
);

router.get(
  '/bank/:id',
  authenticate,
  requireRole('teacher', 'admin'),
  validateObjectId('id'),
  asyncHandler(async (req, res) => {
    const exam = await Exam.findById(req.params.id)
      .populate('author', '_id fullName school')
      .populate('teacherId', '_id fullName school')
      .populate('reviewedBy', '_id fullName');

    if (!exam) {
      throw new AppError(404, 'Không tìm thấy đề trong Ngân hàng đề.', 'EXAM_NOT_FOUND');
    }
    const isOwner = exam.teacherId?._id
      ? exam.teacherId._id.equals(req.user._id)
      : exam.teacherId.equals(req.user._id);

    if (exam.status !== 'approved' && !isOwner && req.user.role !== 'admin') {
      throw new AppError(403, 'Đề này chưa được phê duyệt lên Ngân hàng đề công khai.', 'FORBIDDEN');
    }

    const authorObj =
      exam.author?.fullName ? exam.author : exam.teacherId?.fullName ? exam.teacherId : null;

    return res.status(200).json({
      exam: {
        ...exam.toJSON(),
        author: authorObj,
        totalQuestions: exam.questions.length,
        questionsCount: exam.questions.length,
      },
    });
  })
);

router.post(
  '/',
  authenticate,
  requireRole('teacher'),
  asyncHandler(async (req, res) => {
    const settings = parseExamSettings(req.body);
    const classIds = await resolveTeacherClassIds(req.body?.classIds, req.user._id);
    const questions = validateAndNormalizeQuestions(req.body?.questions);

    const created = await Exam.create({
      ...settings,
      teacherId: req.user._id,
      author: req.user._id,
      status: 'private',
      classIds,
      questions,
    });

    await created.populate('classIds', '_id name subject joinCode');
    if (classIds.length > 0) {
      await notifyAssignedStudents(classIds, created);
    }

    return res.status(201).json({
      exam: formatTeacherSingleExam(created, false),
      message: 'Tạo đề kiểm tra thành công.',
    });
  })
);

router.get(
  '/',
  authenticate,
  asyncHandler(async (req, res) => {
    const { classId, status, search } = req.query;
    if (classId !== undefined && classId !== '' && !isValidObjectId(classId)) {
      throw new AppError(400, 'Mã định danh không hợp lệ.', 'INVALID_ID');
    }

    if (req.user.role === 'teacher') {
      const filter = { teacherId: req.user._id };
      if (classId) {
        filter.classIds = classId;
      }
      if (status && status !== 'all' && EXAM_STATUS_VALUES.includes(status)) {
        filter.status = status;
      }
      if (search && String(search).trim()) {
        const rx = new RegExp(escapeRegex(String(search).trim()), 'i');
        filter.$or = [{ title: rx }, { subject: rx }, { grade: rx }];
      }

      const exams = await Exam.find(filter)
        .select('-questions')
        .populate('classIds', '_id name subject joinCode')
        .sort({ createdAt: -1 })
        .lean();

      // Fetch question counts cleanly without pulling full question arrays
      const examIds = exams.map((e) => e._id);
      const [questionCounts, submissionStats] = await Promise.all([
        examIds.length > 0
          ? Exam.aggregate([
            { $match: { _id: { $in: examIds } } },
            { $project: { count: { $size: '$questions' } } },
          ])
          : [],
        examIds.length > 0
          ? Submission.aggregate([
            { $match: { examId: { $in: examIds } } },
            {
              $group: {
                _id: '$examId',
                total: { $sum: 1 },
                submitted: {
                  $sum: { $cond: [{ $ne: ['$status', 'in_progress'] }, 1, 0] },
                },
              },
            },
          ])
          : [],
      ]);

      const qCountMap = new Map(questionCounts.map((r) => [String(r._id), r.count]));
      const statsMap = new Map(submissionStats.map((r) => [String(r._id), r]));

      return res.status(200).json({
        exams: exams.map((exam) =>
          formatExamForTeacherList(
            { ...exam, questionsCount: qCountMap.get(String(exam._id)) || 0 },
            statsMap
          )
        ),
      });
    }

    // Student list
    const enrolledClasses = await Class.find({ students: req.user._id })
      .select('_id name subject joinCode')
      .lean();

    if (classId) {
      const isEnrolled = enrolledClasses.some((c) => String(c._id) === String(classId));
      if (!isEnrolled) {
        throw new AppError(403, 'Bạn chưa tham gia lớp học này.', 'FORBIDDEN');
      }
    }

    const targetClassIds = classId
      ? [classId]
      : enrolledClasses.map((c) => c._id);

    if (targetClassIds.length === 0) {
      return res.status(200).json({ exams: [] });
    }

    const exams = await Exam.find({ classIds: { $in: targetClassIds } })
      .sort({ createdAt: -1 });

    const examIds = exams.map((e) => e._id);
    const submissions =
      examIds.length > 0
        ? await Submission.find({
          examId: { $in: examIds },
          studentId: req.user._id,
        }).sort({ attemptNumber: 1 })
        : [];

    const now = new Date();
    const examById = new Map(exams.map((e) => [String(e._id), e]));
    const attemptsByExam = new Map();

    for (const sub of submissions) {
      const exam = examById.get(String(sub.examId));
      if (!exam) continue;
      const { attempt: resolved } = await autoFinalizeIfExpired(sub, exam, now);
      const key = String(resolved.examId);
      if (!attemptsByExam.has(key)) attemptsByExam.set(key, []);
      attemptsByExam.get(key).push(resolved);
    }

    const formatted = exams.map((exam) =>
      formatExamMetadataForStudent(
        exam,
        enrolledClasses,
        attemptsByExam.get(String(exam._id)) || [],
        now
      )
    );

    return res.status(200).json({ exams: formatted });
  })
);

router.get(
  '/:id/public-info',
  optionalAuthenticate,
  validateObjectId('id'),
  asyncHandler(async (req, res) => {
    const exam = await Exam.findById(req.params.id).populate('teacherId', '_id fullName school');
    if (!exam) {
      throw new AppError(404, 'Không tìm thấy bài kiểm tra.', 'EXAM_NOT_FOUND');
    }

    const now = new Date();
    const teacherInfo = exam.teacherId
      ? {
          _id: exam.teacherId._id,
          fullName: exam.teacherId.fullName,
          school: exam.teacherId.school || '',
        }
      : null;

    if (!exam.isPublic) {
      if (!req.user) {
        throw new AppError(
          401,
          'Bài kiểm tra này yêu cầu đăng nhập tài khoản học sinh trong lớp.',
          'UNAUTHORIZED'
        );
      }
      if (req.user.role !== 'student') {
        return res.status(200).json({
          viewerRole: req.user.role,
          requiresGuestInfo: false,
          exam: {
            _id: exam._id,
            title: exam.title,
            description: exam.description || '',
            subject: exam.subject || '',
            grade: exam.grade || '',
            durationMinutes: exam.durationMinutes,
            isPublic: false,
            totalQuestions: exam.questions.length,
            teacher: teacherInfo,
            serverNow: now,
            canStart: false,
          },
        });
      }
      const enrolled = await Class.find({
        _id: { $in: exam.classIds },
        students: req.user._id,
      })
        .select('_id name subject joinCode')
        .lean();
      if (enrolled.length === 0) {
        throw new AppError(403, 'Bạn không thuộc lớp học được giao bài kiểm tra này.', 'FORBIDDEN');
      }
      const rawAttempts = await Submission.find({
        examId: exam._id,
        studentId: req.user._id,
      }).sort({ attemptNumber: 1 });
      const attempts = [];
      for (const sub of rawAttempts) {
        const { attempt: resolved } = await autoFinalizeIfExpired(sub, exam, now);
        attempts.push(resolved);
      }
      return res.status(200).json({
        viewerRole: 'student',
        requiresGuestInfo: false,
        exam: {
          ...formatExamMetadataForStudent(exam, enrolled, attempts, now),
          teacher: teacherInfo,
        },
      });
    }

    if (req.user?.role === 'student') {
      const enrolled = await Class.find({
        _id: { $in: exam.classIds },
        students: req.user._id,
      })
        .select('_id name subject joinCode')
        .lean();
      const rawAttempts = await Submission.find({
        examId: exam._id,
        studentId: req.user._id,
      }).sort({ attemptNumber: 1 });
      const attempts = [];
      for (const sub of rawAttempts) {
        const { attempt: resolved } = await autoFinalizeIfExpired(sub, exam, now);
        attempts.push(resolved);
      }
      return res.status(200).json({
        viewerRole: 'student',
        requiresGuestInfo: false,
        exam: {
          ...formatExamMetadataForStudent(exam, enrolled, attempts, now),
          teacher: teacherInfo,
        },
      });
    }

    if (req.user) {
      return res.status(200).json({
        viewerRole: req.user.role,
        requiresGuestInfo: false,
        exam: {
          _id: exam._id,
          title: exam.title,
          description: exam.description || '',
          subject: exam.subject || '',
          grade: exam.grade || '',
          durationMinutes: exam.durationMinutes,
          openAt: exam.openAt,
          closeAt: exam.closeAt,
          maxAttempts: exam.maxAttempts,
          maxTabSwitches: exam.maxTabSwitches,
          allowReview: Boolean(exam.allowReview),
          requireFullscreen: exam.requireFullscreen !== false,
          isPublic: true,
          totalQuestions: exam.questions.length,
          teacher: teacherInfo,
          serverNow: now,
          canStart: false,
        },
      });
    }

    let hasActiveGuestAttempt = false;
    if (req.guestAttempt && req.guestAttempt.examId === String(exam._id)) {
      const att = await Submission.findOne({
        _id: req.guestAttempt.attemptId,
        examId: exam._id,
        isGuest: true,
      });
      if (att && att.status === 'in_progress') {
        const { expired } = await autoFinalizeIfExpired(att, exam, now);
        if (!expired) {
          hasActiveGuestAttempt = true;
        }
      }
    }

    const isBeforeOpen = Boolean(exam.openAt && now.getTime() < new Date(exam.openAt).getTime());
    const isAfterClose = Boolean(exam.closeAt && now.getTime() >= new Date(exam.closeAt).getTime());

    return res.status(200).json({
      viewerRole: 'guest',
      requiresGuestInfo: !hasActiveGuestAttempt,
      hasActiveGuestAttempt,
      exam: {
        _id: exam._id,
        title: exam.title,
        description: exam.description || '',
        subject: exam.subject || '',
        grade: exam.grade || '',
        durationMinutes: exam.durationMinutes,
        openAt: exam.openAt,
        closeAt: exam.closeAt,
        maxAttempts: exam.maxAttempts,
        maxTabSwitches: exam.maxTabSwitches,
        shuffleQuestions: Boolean(exam.shuffleQuestions),
        shuffleOptions: Boolean(exam.shuffleOptions),
        allowReview: Boolean(exam.allowReview),
        requireFullscreen: exam.requireFullscreen !== false,
        isPublic: true,
        totalQuestions: exam.questions.length,
        teacher: teacherInfo,
        serverNow: now,
        notOpenedYet: isBeforeOpen,
        isClosed: isAfterClose,
        canStart: !isBeforeOpen && !isAfterClose,
      },
    });
  })
);

router.get(
  '/:id',
  authenticate,
  validateObjectId('id'),
  asyncHandler(async (req, res) => {
    const exam = await Exam.findById(req.params.id);
    if (!exam) {
      throw new AppError(404, 'Không tìm thấy bài kiểm tra.', 'EXAM_NOT_FOUND');
    }

    if (req.user.role === 'teacher') {
      if (!exam.teacherId.equals(req.user._id)) {
        throw new AppError(403, 'Bạn không có quyền truy cập bài kiểm tra này.', 'FORBIDDEN');
      }
      await exam.populate('classIds', '_id name subject joinCode');
      const hasAttempts = Boolean(await Submission.exists({ examId: exam._id }));

      return res.status(200).json({
        exam: formatTeacherSingleExam(exam, hasAttempts),
      });
    }

    // Student detail: metadata only, ZERO questions/answers
    const enrolledClasses = await Class.find({
      _id: { $in: exam.classIds },
      students: req.user._id,
    })
      .select('_id name subject joinCode')
      .lean();

    if (enrolledClasses.length === 0 && !exam.isPublic) {
      throw new AppError(403, 'Bạn không thuộc lớp học được giao bài kiểm tra này.', 'FORBIDDEN');
    }

    const now = new Date();
    const rawAttempts = await Submission.find({
      examId: exam._id,
      studentId: req.user._id,
    }).sort({ attemptNumber: 1 });

    const attempts = [];
    for (const sub of rawAttempts) {
      const { attempt: resolved } = await autoFinalizeIfExpired(sub, exam, now);
      attempts.push(resolved);
    }

    return res.status(200).json({
      exam: formatExamMetadataForStudent(exam, enrolledClasses, attempts, now),
    });
  })
);

router.patch(
  '/:id/public',
  authenticate,
  requireRole('teacher'),
  validateObjectId('id'),
  asyncHandler(async (req, res) => {
    const exam = await Exam.findById(req.params.id);
    if (!exam) {
      throw new AppError(404, 'Không tìm thấy bài kiểm tra.', 'EXAM_NOT_FOUND');
    }
    if (!exam.teacherId.equals(req.user._id)) {
      throw new AppError(403, 'Bạn không có quyền chỉnh sửa bài kiểm tra này.', 'FORBIDDEN');
    }

    exam.isPublic = Boolean(req.body?.isPublic);
    await exam.save();
    await exam.populate('classIds', '_id name subject joinCode');
    const hasAttempts = Boolean(await Submission.exists({ examId: exam._id }));

    return res.status(200).json({
      exam: formatTeacherSingleExam(exam, hasAttempts),
      message: exam.isPublic
        ? 'Đã mở công khai bài kiểm tra cho học sinh tự do.'
        : 'Đã chuyển bài kiểm tra về chế độ chỉ dành cho lớp được giao.',
    });
  })
);

router.put(
  '/:id',
  authenticate,
  requireRole('teacher'),
  validateObjectId('id'),
  asyncHandler(async (req, res) => {
    const exam = await Exam.findById(req.params.id);
    if (!exam) {
      throw new AppError(404, 'Không tìm thấy bài kiểm tra.', 'EXAM_NOT_FOUND');
    }
    if (!exam.teacherId.equals(req.user._id)) {
      throw new AppError(403, 'Bạn không có quyền chỉnh sửa bài kiểm tra này.', 'FORBIDDEN');
    }

    if (['pending', 'approved'].includes(exam.status)) {
      throw new AppError(
        400,
        exam.status === 'pending'
          ? 'Đề đang chờ Quản trị viên xét duyệt, không thể chỉnh sửa trực tiếp. Hãy rút duyệt hoặc nhân bản thành bản mới trong Đề của tôi.'
          : 'Đề đã lên Ngân hàng đề công khai, không thể chỉnh sửa trực tiếp. Vui lòng nhân bản thành bản mới trong Đề của tôi.',
        'BANK_EXAM_LOCKED'
      );
    }

    const hasAttempts = Boolean(await Submission.exists({ examId: exam._id }));

    if (hasAttempts && req.body?.questions !== undefined) {
      if (!areQuestionsIdentical(exam.questions, req.body.questions)) {
        throw new AppError(
          400,
          'Đề kiểm tra đã có học sinh làm bài, không thể chỉnh sửa danh sách câu hỏi. Vui lòng nhân bản thành đề mới.',
          'QUESTIONS_LOCKED'
        );
      }
    }

    const prevClassIdSet = new Set((exam.classIds || []).map((id) => String(id)));
    const settings = parseExamSettings(req.body, exam);
    const classIds =
      req.body?.classIds !== undefined
        ? await resolveTeacherClassIds(req.body.classIds, req.user._id)
        : exam.classIds;

    Object.assign(exam, settings, { classIds });

    if (!hasAttempts && req.body?.questions !== undefined) {
      exam.questions = validateAndNormalizeQuestions(req.body.questions);
    }

    await exam.save();
    await exam.populate('classIds', '_id name subject joinCode');

    const newlyAssignedClassIds = (classIds || [])
      .map((c) => c._id || c)
      .filter((id) => !prevClassIdSet.has(String(id)));
    if (newlyAssignedClassIds.length > 0) {
      await notifyAssignedStudents(newlyAssignedClassIds, exam);
    }

    return res.status(200).json({
      exam: formatTeacherSingleExam(exam, hasAttempts),
      message: 'Cập nhật đề kiểm tra thành công.',
    });
  })
);

router.post(
  '/:id/submit-review',
  authenticate,
  requireRole('teacher'),
  validateObjectId('id'),
  asyncHandler(async (req, res) => {
    const exam = await Exam.findById(req.params.id);
    if (!exam) {
      throw new AppError(404, 'Không tìm thấy đề kiểm tra.', 'EXAM_NOT_FOUND');
    }
    if (!exam.teacherId.equals(req.user._id)) {
      throw new AppError(403, 'Bạn không có quyền gửi duyệt đề này.', 'FORBIDDEN');
    }
    if (exam.status === 'pending') {
      throw new AppError(400, 'Đề này đang trong danh sách chờ duyệt.', 'ALREADY_PENDING');
    }
    if (exam.status === 'approved') {
      throw new AppError(400, 'Đề này đã có mặt trên Ngân hàng đề.', 'ALREADY_APPROVED');
    }
    if (!String(exam.subject || '').trim()) {
      throw new AppError(
        400,
        'Vui lòng cập nhật Môn học cho đề trước khi gửi lên Ngân hàng đề.',
        'VALIDATION_ERROR'
      );
    }

    const duplicateReport = await detectDuplicates({
      questions: exam.questions,
      subject: exam.subject,
      excludeExamId: exam._id,
    });

    exam.status = 'pending';
    exam.submittedForReviewAt = new Date();
    exam.reviewedBy = null;
    exam.reviewedAt = null;
    exam.rejectionReason = '';
    exam.duplicateReport = duplicateReport;
    await exam.save();
    await exam.populate('classIds', '_id name subject joinCode');
    const hasAttempts = Boolean(await Submission.exists({ examId: exam._id }));

    return res.status(200).json({
      exam: formatTeacherSingleExam(exam, hasAttempts),
      duplicateReport,
      message: duplicateReport.hasDuplicates
        ? `Đã gửi lên Ngân hàng đề (cảnh báo ${duplicateReport.duplicateCount} câu nghi ngờ trùng lặp để Quản trị viên xem xét).`
        : 'Đã gửi đề lên Ngân hàng đề, đang chờ Quản trị viên phê duyệt.',
    });
  })
);

router.post(
  '/:id/withdraw-review',
  authenticate,
  requireRole('teacher'),
  validateObjectId('id'),
  asyncHandler(async (req, res) => {
    const exam = await Exam.findById(req.params.id);
    if (!exam) {
      throw new AppError(404, 'Không tìm thấy đề kiểm tra.', 'EXAM_NOT_FOUND');
    }
    if (!exam.teacherId.equals(req.user._id)) {
      throw new AppError(403, 'Bạn không có quyền thao tác trên đề này.', 'FORBIDDEN');
    }
    if (exam.status !== 'pending') {
      throw new AppError(400, 'Chỉ có thể rút đề đang ở trạng thái chờ duyệt.', 'INVALID_STATUS');
    }

    exam.status = 'private';
    exam.submittedForReviewAt = null;
    await exam.save();
    await exam.populate('classIds', '_id name subject joinCode');
    const hasAttempts = Boolean(await Submission.exists({ examId: exam._id }));

    return res.status(200).json({
      exam: formatTeacherSingleExam(exam, hasAttempts),
      message: 'Đã rút đề về trạng thái riêng tư trong Đề của tôi.',
    });
  })
);

router.post(
  '/:id/clone',
  authenticate,
  requireRole('teacher'),
  validateObjectId('id'),
  asyncHandler(async (req, res) => {
    const exam = await Exam.findById(req.params.id);
    if (!exam) {
      throw new AppError(404, 'Không tìm thấy bài kiểm tra.', 'EXAM_NOT_FOUND');
    }

    const isOwner = exam.teacherId.equals(req.user._id);
    const isApprovedBankExam = exam.status === 'approved';
    if (!isOwner && !isApprovedBankExam) {
      throw new AppError(403, 'Bạn không có quyền nhân bản bài kiểm tra này.', 'FORBIDDEN');
    }

    const classIds =
      req.body?.classIds !== undefined
        ? await resolveTeacherClassIds(req.body.classIds, req.user._id)
        : isOwner
          ? exam.classIds
          : [];

    const titleOverride = typeof req.body?.title === 'string' && req.body.title.trim()
      ? req.body.title.trim()
      : `${exam.title} (Bản sao)`;

    const settings = parseExamSettings(
      {
        ...(req.body || {}),
        title: titleOverride,
        durationMinutes: req.body?.durationMinutes ?? exam.durationMinutes,
      },
      exam
    );

    const clonedQuestions = exam.questions.map((q) => ({
      questionType: q.questionType || 'mcq',
      points: getQuestionPoints(q),
      media: q.media?.url
        ? {
            type: q.media.type,
            url: q.media.url,
            publicId: q.media.publicId || '',
            fileName: q.media.fileName || '',
          }
        : null,
      content: q.content,
      options: (q.options || []).map((o) => ({ key: o.key, text: o.text })),
      correctAnswer: q.correctAnswer || null,
      subQuestions: (q.subQuestions || []).map((sq) => ({
        key: sq.key,
        text: sq.text,
        isTrue: Boolean(sq.isTrue),
      })),
      correctText: q.correctText || '',
      acceptedAnswers: Array.isArray(q.acceptedAnswers) ? [...q.acceptedAnswers] : [],
      sampleAnswer: q.sampleAnswer || '',
      explanation: q.explanation || '',
    }));

    const cloned = await Exam.create({
      ...settings,
      teacherId: req.user._id,
      author: req.user._id,
      status: 'private',
      submittedForReviewAt: null,
      reviewedBy: null,
      reviewedAt: null,
      rejectionReason: '',
      duplicateReport: null,
      classIds,
      questions: clonedQuestions,
    });

    await cloned.populate('classIds', '_id name subject joinCode');
    if (classIds.length > 0) {
      await notifyAssignedStudents(classIds, cloned);
    }

    return res.status(201).json({
      exam: formatTeacherSingleExam(cloned, false),
      message: isApprovedBankExam && !isOwner
        ? 'Đã lấy đề từ Ngân hàng đề về mục Đề của tôi.'
        : 'Nhân bản đề kiểm tra thành công.',
    });
  })
);

router.delete(
  '/:id',
  authenticate,
  requireRole('teacher'),
  validateObjectId('id'),
  asyncHandler(async (req, res) => {
    const exam = await Exam.findById(req.params.id);
    if (!exam) {
      throw new AppError(404, 'Không tìm thấy bài kiểm tra.', 'EXAM_NOT_FOUND');
    }
    if (!exam.teacherId.equals(req.user._id)) {
      throw new AppError(403, 'Bạn không có quyền xóa bài kiểm tra này.', 'FORBIDDEN');
    }
    if (exam.status === 'approved') {
      throw new AppError(
        403,
        'Đề đã được phê duyệt lên Ngân hàng đề công khai. Chỉ Quản trị viên mới có quyền gỡ bỏ.',
        'FORBIDDEN'
      );
    }

    await Submission.deleteMany({ examId: exam._id });
    await exam.deleteOne();

    return res.status(200).json({
      message: 'Đã xóa bài kiểm tra.',
    });
  })
);

const startOrResumeAttemptHandler = asyncHandler(async (req, res) => {
  const exam = await Exam.findById(req.params.id);
  if (!exam) {
    throw new AppError(404, 'Không tìm thấy bài kiểm tra.', 'EXAM_NOT_FOUND');
  }

  const now = new Date();

  if (req.user && req.user.role !== 'student') {
    throw new AppError(
      403,
      'Chỉ học sinh hoặc thí sinh tự do mới có thể bắt đầu làm bài kiểm tra.',
      'FORBIDDEN'
    );
  }

  // Unauthenticated guest path (only allowed for public exams)
  if (!req.user) {
    if (!exam.isPublic) {
      throw new AppError(401, 'Vui lòng đăng nhập để tiếp tục.', 'UNAUTHORIZED');
    }

    if (req.guestAttempt && req.guestAttempt.examId === String(exam._id)) {
      const existingGuest = await Submission.findOne({
        _id: req.guestAttempt.attemptId,
        examId: exam._id,
        isGuest: true,
      });
      if (existingGuest && existingGuest.status === 'in_progress') {
        const { expired, attempt: resolved } = await autoFinalizeIfExpired(existingGuest, exam, now);
        if (!expired && resolved.status === 'in_progress') {
          return res.status(200).json({
            ...formatActiveAttemptPayload(resolved, exam, now),
            guestToken: extractGuestAttemptToken(req),
          });
        }
      }
    }

    if (exam.openAt && now.getTime() < new Date(exam.openAt).getTime()) {
      throw new AppError(403, 'Bài kiểm tra chưa đến thời gian mở.', 'EXAM_NOT_OPEN');
    }
    if (exam.closeAt && now.getTime() >= new Date(exam.closeAt).getTime()) {
      throw new AppError(403, 'Bài kiểm tra đã hết hạn.', 'EXAM_CLOSED');
    }

    const guestInfo = parseGuestInfo(req.body);
    const effectiveDeadline = computeEffectiveDeadline(now, exam.durationMinutes, exam.closeAt);
    const { questionOrder, optionOrders } = buildAttemptSnapshot(exam);
    const maxScore =
      Math.round(
        (exam.questions || []).reduce((sum, q) => sum + getQuestionPoints(q), 0) * 100
      ) / 100;
    const hasEssay = (exam.questions || []).some((q) => (q.questionType || 'mcq') === 'essay');

    const payload = {
      examId: exam._id,
      classId: null,
      studentId: null,
      isGuest: true,
      guestInfo,
      attemptNumber: 1,
      status: 'in_progress',
      gradingStatus: hasEssay ? 'pending_manual' : 'auto_graded',
      startedAt: now,
      effectiveDeadline,
      questionOrder,
      optionOrders,
      answers: {},
      flaggedQuestions: [],
      totalQuestions: exam.questions.length,
      maxScore,
    };

    let created;
    try {
      created = await Submission.create(payload);
    } catch (err) {
      if (err?.code === 11000) {
        // Guard against an older Atlas index created before partialFilterExpression was added
        await Submission.syncIndexes().catch(() => {});
        created = await Submission.create(payload);
      } else {
        throw err;
      }
    }

    const guestToken = signGuestAttemptToken(created);
    return res.status(200).json({
      ...formatActiveAttemptPayload(created, exam, now),
      guestToken,
    });
  }

  // Authenticated student path
  const enrolledClasses = await Class.find({
    _id: { $in: exam.classIds },
    students: req.user._id,
  })
    .select('_id name')
    .lean();

  if (enrolledClasses.length === 0 && !exam.isPublic) {
    throw new AppError(403, 'Bạn không thuộc lớp học được giao bài kiểm tra này.', 'FORBIDDEN');
  }

  const requestedClassId = req.body?.classId || req.query?.classId;
  let targetClassId = enrolledClasses.length > 0 ? enrolledClasses[0]._id : null;
  if (requestedClassId) {
    const matched = enrolledClasses.find((c) => String(c._id) === String(requestedClassId));
    if (matched) targetClassId = matched._id;
  }

  const existingAttempts = await Submission.find({
    examId: exam._id,
    studentId: req.user._id,
  }).sort({ attemptNumber: 1 });

  let activeAttempt = null;
  for (const att of existingAttempts) {
    if (att.status === 'in_progress') {
      const { expired, attempt: resolved } = await autoFinalizeIfExpired(att, exam, now);
      if (!expired && resolved.status === 'in_progress') {
        activeAttempt = resolved;
        break;
      }
    }
  }

  if (activeAttempt) {
    return res.status(200).json(formatActiveAttemptPayload(activeAttempt, exam, now));
  }

  if (exam.openAt && now.getTime() < new Date(exam.openAt).getTime()) {
    throw new AppError(403, 'Bài kiểm tra chưa đến thời gian mở.', 'EXAM_NOT_OPEN');
  }
  if (exam.closeAt && now.getTime() >= new Date(exam.closeAt).getTime()) {
    throw new AppError(403, 'Bài kiểm tra đã hết hạn.', 'EXAM_CLOSED');
  }
  if (existingAttempts.length >= exam.maxAttempts) {
    throw new AppError(403, 'Bạn đã sử dụng hết số lượt làm bài cho phép.', 'MAX_ATTEMPTS_REACHED');
  }

  const attemptNumber = existingAttempts.length + 1;
  const effectiveDeadline = computeEffectiveDeadline(now, exam.durationMinutes, exam.closeAt);
  const { questionOrder, optionOrders } = buildAttemptSnapshot(exam);
  const maxScore = Math.round(
    (exam.questions || []).reduce((sum, q) => sum + getQuestionPoints(q), 0) * 100
  ) / 100;
  const hasEssay = (exam.questions || []).some((q) => (q.questionType || 'mcq') === 'essay');

  let created;
  try {
    created = await Submission.create({
      examId: exam._id,
      classId: targetClassId,
      studentId: req.user._id,
      isGuest: false,
      attemptNumber,
      status: 'in_progress',
      gradingStatus: hasEssay ? 'pending_manual' : 'auto_graded',
      startedAt: now,
      effectiveDeadline,
      questionOrder,
      optionOrders,
      answers: {},
      flaggedQuestions: [],
      totalQuestions: exam.questions.length,
      maxScore,
    });
  } catch (err) {
    if (err?.code === 11000) {
      // Handle rare concurrent double-click race cleanly
      const concurrent = await Submission.findOne({
        examId: exam._id,
        studentId: req.user._id,
        status: 'in_progress',
      });
      if (concurrent) {
        return res.status(200).json(formatActiveAttemptPayload(concurrent, exam, new Date()));
      }
    }
    throw err;
  }

  return res.status(200).json(formatActiveAttemptPayload(created, exam, now));
});

router.get(
  '/:id/start',
  optionalAuthenticate,
  validateObjectId('id'),
  startOrResumeAttemptHandler
);

router.post(
  '/:id/start',
  optionalAuthenticate,
  validateObjectId('id'),
  startOrResumeAttemptHandler
);

router.get(
  '/:id/results',
  authenticate,
  requireRole('teacher'),
  validateObjectId('id'),
  asyncHandler(async (req, res) => {
    const classId = req.query?.classId;
    if (classId !== undefined && classId !== '' && !isValidObjectId(classId)) {
      throw new AppError(400, 'Mã định danh không hợp lệ.', 'INVALID_ID');
    }

    const exam = await Exam.findById(req.params.id);
    if (!exam) {
      throw new AppError(404, 'Không tìm thấy bài kiểm tra.', 'EXAM_NOT_FOUND');
    }
    if (!exam.teacherId.equals(req.user._id)) {
      throw new AppError(403, 'Bạn không có quyền xem kết quả bài kiểm tra này.', 'FORBIDDEN');
    }

    const resultsData = await buildExamResultsData(exam, classId || null);
    return res.status(200).json(resultsData);
  })
);

router.get(
  '/:id/results/export',
  authenticate,
  requireRole('teacher'),
  validateObjectId('id'),
  asyncHandler(async (req, res) => {
    const classId = req.query?.classId;
    if (classId !== undefined && classId !== '' && !isValidObjectId(classId)) {
      throw new AppError(400, 'Mã định danh không hợp lệ.', 'INVALID_ID');
    }

    const exam = await Exam.findById(req.params.id);
    if (!exam) {
      throw new AppError(404, 'Không tìm thấy bài kiểm tra.', 'EXAM_NOT_FOUND');
    }
    if (!exam.teacherId.equals(req.user._id)) {
      throw new AppError(403, 'Bạn không có quyền xuất kết quả bài kiểm tra này.', 'FORBIDDEN');
    }

    const resultsData = await buildExamResultsData(exam, classId || null);
    const csv = buildExamResultsCsv(resultsData);

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="ket-qua-bai-thi.csv"');
    return res.status(200).send(Buffer.from(csv, 'utf8'));
  })
);

export default router;

