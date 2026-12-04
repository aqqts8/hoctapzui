import express from 'express';
import bcrypt from 'bcryptjs';
import { Class } from '../models/Class.js';
import { Exam, EXAM_STATUS_VALUES } from '../models/Exam.js';
import { Material } from '../models/Material.js';
import { Submission } from '../models/Submission.js';
import { User } from '../models/User.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validateObjectId } from '../middleware/validateObjectId.js';
import { detectDuplicates } from '../services/duplicateDetector.js';
import { notifyUsers } from '../services/notificationService.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { escapeRegex } from '../utils/sanitize.js';

const router = express.Router();

router.use(authenticate, requireRole('admin'));

function getBcryptRounds() {
  const configured = Number(process.env.BCRYPT_ROUNDS);
  return Number.isInteger(configured) && configured >= 4 && configured <= 14 ? configured : 12;
}

function formatAdminUser(user) {
  return {
    _id: user._id,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    authProvider: user.authProvider || 'local',
    phone: user.phone || '',
    className: user.className || '',
    school: user.school || '',
    isBlocked: Boolean(user.isBlocked),
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

function formatAdminExamSummary(exam, qCountMap) {
  const authorObj =
    typeof exam.author === 'object' && exam.author?.fullName
      ? exam.author
      : typeof exam.teacherId === 'object' && exam.teacherId?.fullName
        ? exam.teacherId
        : null;

  return {
    _id: exam._id,
    title: exam.title,
    description: exam.description || '',
    subject: exam.subject || '',
    grade: exam.grade || '',
    status: exam.status || 'private',
    author: authorObj
      ? {
          _id: authorObj._id,
          fullName: authorObj.fullName,
          email: authorObj.email,
          school: authorObj.school || '',
        }
      : null,
    reviewedBy:
      typeof exam.reviewedBy === 'object' && exam.reviewedBy?.fullName
        ? {
            _id: exam.reviewedBy._id,
            fullName: exam.reviewedBy.fullName,
            email: exam.reviewedBy.email,
          }
        : null,
    submittedForReviewAt: exam.submittedForReviewAt || null,
    reviewedAt: exam.reviewedAt || null,
    rejectionReason: exam.rejectionReason || '',
    durationMinutes: exam.durationMinutes,
    questionsCount: qCountMap.get(String(exam._id)) ?? exam.questions?.length ?? 0,
    duplicateReport: exam.duplicateReport || null,
    createdAt: exam.createdAt,
    updatedAt: exam.updatedAt,
  };
}

router.get(
  '/overview',
  asyncHandler(async (_req, res) => {
    const [
      userRoleAgg,
      blockedUsersCount,
      classesCount,
      materialsCount,
      examStatusAgg,
      submissionsCount,
      recentPendingRaw,
      examSubjectAgg,
      materialSubjectAgg,
    ] = await Promise.all([
      User.aggregate([{ $group: { _id: '$role', count: { $sum: 1 } } }]),
      User.countDocuments({ isBlocked: true }),
      Class.countDocuments({}),
      Material.countDocuments({}),
      Exam.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      Submission.countDocuments({}),
      Exam.find({ status: 'pending' })
        .select('-questions')
        .populate('author', '_id fullName email school')
        .populate('teacherId', '_id fullName email school')
        .sort({ submittedForReviewAt: -1, updatedAt: -1 })
        .limit(5)
        .lean(),
      Exam.aggregate([
        { $match: { subject: { $exists: true, $ne: '' } } },
        { $group: { _id: '$subject', count: { $sum: 1 } } },
      ]),
      Material.aggregate([
        { $match: { subject: { $exists: true, $ne: '' } } },
        { $group: { _id: '$subject', count: { $sum: 1 } } },
      ]),
    ]);

    const roleMap = new Map(userRoleAgg.map((r) => [r._id, r.count]));
    const studentCount = roleMap.get('student') || 0;
    const teacherCount = roleMap.get('teacher') || 0;
    const adminCount = roleMap.get('admin') || 0;

    const statusMap = new Map(examStatusAgg.map((r) => [r._id || 'private', r.count]));
    const privateCount = statusMap.get('private') || 0;
    const pendingCount = statusMap.get('pending') || 0;
    const approvedCount = statusMap.get('approved') || 0;
    const rejectedCount = statusMap.get('rejected') || 0;

    const pendingIds = recentPendingRaw.map((e) => e._id);
    const pendingQuestionCounts =
      pendingIds.length > 0
        ? await Exam.aggregate([
            { $match: { _id: { $in: pendingIds } } },
            { $project: { count: { $size: '$questions' } } },
          ])
        : [];
    const qCountMap = new Map(pendingQuestionCounts.map((r) => [String(r._id), r.count]));

    const subjectStatsMap = new Map();
    for (const row of examSubjectAgg) {
      const name = String(row._id || '').trim();
      if (!name) continue;
      const entry = subjectStatsMap.get(name) || {
        subject: name,
        examsCount: 0,
        materialsCount: 0,
        totalCount: 0,
      };
      entry.examsCount += row.count;
      entry.totalCount += row.count;
      subjectStatsMap.set(name, entry);
    }
    for (const row of materialSubjectAgg) {
      const name = String(row._id || '').trim();
      if (!name) continue;
      const entry = subjectStatsMap.get(name) || {
        subject: name,
        examsCount: 0,
        materialsCount: 0,
        totalCount: 0,
      };
      entry.materialsCount += row.count;
      entry.totalCount += row.count;
      subjectStatsMap.set(name, entry);
    }

    const topSubjects = [...subjectStatsMap.values()]
      .sort((a, b) => b.totalCount - a.totalCount || a.subject.localeCompare(b.subject, 'vi'))
      .slice(0, 8);

    return res.status(200).json({
      users: {
        total: studentCount + teacherCount + adminCount,
        student: studentCount,
        teacher: teacherCount,
        admin: adminCount,
        blocked: blockedUsersCount,
      },
      classesCount,
      materialsCount,
      submissionsCount,
      exams: {
        total: privateCount + pendingCount + approvedCount + rejectedCount,
        private: privateCount,
        pending: pendingCount,
        approved: approvedCount,
        rejected: rejectedCount,
      },
      recentPendingExams: recentPendingRaw.map((e) => formatAdminExamSummary(e, qCountMap)),
      topSubjects,
    });
  })
);

router.get(
  '/users',
  asyncHandler(async (req, res) => {
    const { role, status, search } = req.query;
    const conditions = [];

    if (role && role !== 'all' && ['teacher', 'student', 'admin'].includes(String(role))) {
      conditions.push({ role: String(role) });
    }
    if (status === 'blocked') {
      conditions.push({ isBlocked: true });
    } else if (status === 'active') {
      conditions.push({ isBlocked: { $ne: true } });
    }
    if (search && String(search).trim()) {
      const rx = new RegExp(escapeRegex(String(search).trim()), 'i');
      conditions.push({ $or: [{ fullName: rx }, { email: rx }, { school: rx }] });
    }

    const filter =
      conditions.length === 0 ? {} : conditions.length === 1 ? conditions[0] : { $and: conditions };

    const [users, total, blocked, roleCounts] = await Promise.all([
      User.find(filter).sort({ createdAt: -1 }).lean(),
      User.countDocuments({}),
      User.countDocuments({ isBlocked: true }),
      User.aggregate([{ $group: { _id: '$role', count: { $sum: 1 } } }]),
    ]);

    const rMap = new Map(roleCounts.map((r) => [r._id, r.count]));

    return res.status(200).json({
      users: users.map(formatAdminUser),
      counts: {
        total,
        active: Math.max(0, total - blocked),
        blocked,
        student: rMap.get('student') || 0,
        teacher: rMap.get('teacher') || 0,
        admin: rMap.get('admin') || 0,
      },
    });
  })
);

router.patch(
  '/users/:id',
  validateObjectId('id'),
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.params.id).select(
      '+passwordHash +activeSessionId +resetPasswordTokenHash +resetPasswordExpiresAt'
    );
    if (!user) {
      throw new AppError(404, 'Không tìm thấy tài khoản người dùng.', 'USER_NOT_FOUND');
    }

    const isSelf = String(user._id) === String(req.user._id);

    if (req.body?.isBlocked !== undefined) {
      if (typeof req.body.isBlocked !== 'boolean') {
        throw new AppError(400, 'Trạng thái khóa tài khoản không hợp lệ.', 'VALIDATION_ERROR');
      }
      if (isSelf && req.body.isBlocked === true) {
        throw new AppError(
          400,
          'Bạn không thể tự khóa tài khoản quản trị viên của chính mình.',
          'CANNOT_BLOCK_SELF'
        );
      }
      user.isBlocked = req.body.isBlocked;
      if (req.body.isBlocked === true) {
        user.activeSessionId = null;
      }
    }

    if (req.body?.role !== undefined && req.body.role !== user.role) {
      if (isSelf) {
        throw new AppError(
          400,
          'Bạn không thể tự thay đổi vai trò tài khoản của chính mình.',
          'CANNOT_DEMOTE_SELF'
        );
      }
      if (user.role === 'admin') {
        throw new AppError(
          400,
          'Không thể hạ vai trò của tài khoản quản trị viên.',
          'CANNOT_DEMOTE_ADMIN'
        );
      }
      if (!['teacher', 'student'].includes(req.body.role)) {
        throw new AppError(
          400,
          'Vai trò chỉ có thể chuyển đổi giữa giáo viên và học sinh.',
          'VALIDATION_ERROR'
        );
      }
      user.role = req.body.role;
    }

    if (req.body?.newPassword !== undefined && req.body.newPassword !== '') {
      const newPassword = typeof req.body.newPassword === 'string' ? req.body.newPassword : '';
      if (newPassword.length < 6 || newPassword.length > 128) {
        throw new AppError(400, 'Mật khẩu mới phải từ 6 đến 128 ký tự.', 'VALIDATION_ERROR');
      }
      user.passwordHash = await bcrypt.hash(newPassword, getBcryptRounds());
      user.activeSessionId = null;
      user.resetPasswordTokenHash = null;
      user.resetPasswordExpiresAt = null;
    }

    await user.save();

    return res.status(200).json({
      user: formatAdminUser(user),
      message: 'Cập nhật tài khoản người dùng thành công.',
    });
  })
);

router.get(
  '/classes',
  asyncHandler(async (req, res) => {
    const { grade, subject, search } = req.query;
    const conditions = [];

    if (grade && grade !== 'all') {
      conditions.push({ grade: String(grade).trim() });
    }
    if (subject && subject !== 'all') {
      conditions.push({ subject: String(subject).trim() });
    }
    if (search && String(search).trim()) {
      const rx = new RegExp(escapeRegex(String(search).trim()), 'i');
      conditions.push({
        $or: [{ name: rx }, { subject: rx }, { grade: rx }, { joinCode: rx }],
      });
    }

    const filter =
      conditions.length === 0 ? {} : conditions.length === 1 ? conditions[0] : { $and: conditions };

    const classes = await Class.find(filter)
      .populate('teacherId', '_id fullName email school')
      .sort({ createdAt: -1 })
      .lean();

    const classIds = classes.map((c) => c._id);
    const examAgg =
      classIds.length > 0
        ? await Exam.aggregate([
            { $match: { classIds: { $in: classIds } } },
            { $unwind: '$classIds' },
            { $match: { classIds: { $in: classIds } } },
            { $group: { _id: '$classIds', count: { $sum: 1 } } },
          ])
        : [];
    const examCountMap = new Map(examAgg.map((row) => [String(row._id), row.count]));

    return res.status(200).json({
      classes: classes.map((cls) => ({
        _id: cls._id,
        name: cls.name,
        grade: cls.grade || '',
        subject: cls.subject || '',
        description: cls.description || '',
        joinCode: cls.joinCode,
        teacher: cls.teacherId
          ? {
              _id: cls.teacherId._id,
              fullName: cls.teacherId.fullName,
              email: cls.teacherId.email,
              school: cls.teacherId.school || '',
            }
          : null,
        coTeachersCount: Array.isArray(cls.coTeacherIds) ? cls.coTeacherIds.length : 0,
        studentsCount: Array.isArray(cls.students) ? cls.students.length : 0,
        examsCount: examCountMap.get(String(cls._id)) || 0,
        createdAt: cls.createdAt,
        updatedAt: cls.updatedAt,
      })),
    });
  })
);

router.delete(
  '/classes/:id',
  validateObjectId('id'),
  asyncHandler(async (req, res) => {
    const cls = await Class.findById(req.params.id);
    if (!cls) {
      throw new AppError(404, 'Không tìm thấy lớp học.', 'CLASS_NOT_FOUND');
    }

    await Promise.all([
      Exam.updateMany({ classIds: cls._id }, { $pull: { classIds: cls._id } }),
      Material.updateMany({ classIds: cls._id }, { $pull: { classIds: cls._id } }),
    ]);
    await cls.deleteOne();

    return res.status(200).json({
      message: `Đã xóa lớp học "${cls.name}".`,
    });
  })
);

router.get(
  '/exams',
  asyncHandler(async (req, res) => {
    const { status = 'pending', subject, grade, search } = req.query;
    const conditions = [];

    if (status === 'all') {
      conditions.push({ status: { $in: ['pending', 'approved', 'rejected'] } });
    } else if (EXAM_STATUS_VALUES.includes(status)) {
      conditions.push({ status });
    } else {
      conditions.push({ status: 'pending' });
    }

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

    const [exams, pendingCount, approvedCount, rejectedCount] = await Promise.all([
      Exam.find(filter)
        .select('-questions')
        .populate('author', '_id fullName email school')
        .populate('teacherId', '_id fullName email school')
        .populate('reviewedBy', '_id fullName email')
        .sort({ submittedForReviewAt: -1, updatedAt: -1 })
        .lean(),
      Exam.countDocuments({ status: 'pending' }),
      Exam.countDocuments({ status: 'approved' }),
      Exam.countDocuments({ status: 'rejected' }),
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

    return res.status(200).json({
      exams: exams.map((e) => formatAdminExamSummary(e, qCountMap)),
      counts: {
        pending: pendingCount,
        approved: approvedCount,
        rejected: rejectedCount,
      },
    });
  })
);

router.get(
  '/exams/:id',
  validateObjectId('id'),
  asyncHandler(async (req, res) => {
    const exam = await Exam.findById(req.params.id)
      .populate('author', '_id fullName email school')
      .populate('teacherId', '_id fullName email school')
      .populate('reviewedBy', '_id fullName email');

    if (!exam) {
      throw new AppError(404, 'Không tìm thấy đề kiểm tra.', 'EXAM_NOT_FOUND');
    }

    const liveDuplicateReport = await detectDuplicates({
      questions: exam.questions,
      subject: exam.subject,
      excludeExamId: exam._id,
    });

    const authorObj =
      exam.author?.fullName ? exam.author : exam.teacherId?.fullName ? exam.teacherId : null;

    return res.status(200).json({
      exam: {
        ...exam.toJSON(),
        author: authorObj,
        totalQuestions: exam.questions.length,
        questionsCount: exam.questions.length,
      },
      liveDuplicateReport,
    });
  })
);

router.post(
  '/exams/:id/approve',
  validateObjectId('id'),
  asyncHandler(async (req, res) => {
    const exam = await Exam.findById(req.params.id);
    if (!exam) {
      throw new AppError(404, 'Không tìm thấy đề kiểm tra.', 'EXAM_NOT_FOUND');
    }
    if (!['pending', 'rejected'].includes(exam.status)) {
      throw new AppError(
        400,
        exam.status === 'approved'
          ? 'Đề này đã được phê duyệt lên Ngân hàng đề trước đó.'
          : 'Chỉ có thể phê duyệt các đề đang chờ duyệt hoặc đã bị từ chối.',
        'INVALID_STATUS'
      );
    }

    const report = await detectDuplicates({
      questions: exam.questions,
      subject: exam.subject,
      excludeExamId: exam._id,
    });

    exam.status = 'approved';
    exam.reviewedBy = req.user._id;
    exam.reviewedAt = new Date();
    exam.rejectionReason = '';
    exam.duplicateReport = report;
    await exam.save();

    const authorId = exam.author || exam.teacherId;
    await notifyUsers({
      userIds: [authorId],
      type: 'exam_approved',
      title: 'Đề thi đã được phê duyệt',
      message: `Đề "${exam.title}" đã được duyệt lên Ngân hàng đề công khai.`,
      link: '/teacher/question-bank',
      metadata: { examId: String(exam._id), status: 'approved' },
    });

    return res.status(200).json({
      exam: {
        ...exam.toJSON(),
        totalQuestions: exam.questions.length,
      },
      message: `Đã phê duyệt "${exam.title}" lên Ngân hàng đề công khai.`,
    });
  })
);

router.post(
  '/exams/:id/reject',
  validateObjectId('id'),
  asyncHandler(async (req, res) => {
    const reason = String(req.body?.reason || '').trim();
    if (reason.length < 3) {
      throw new AppError(
        400,
        'Vui lòng nhập rõ lý do từ chối duyệt (tối thiểu 3 ký tự).',
        'VALIDATION_ERROR'
      );
    }

    const exam = await Exam.findById(req.params.id);
    if (!exam) {
      throw new AppError(404, 'Không tìm thấy đề kiểm tra.', 'EXAM_NOT_FOUND');
    }
    if (exam.status !== 'pending') {
      throw new AppError(400, 'Chỉ có thể từ chối các đề đang ở trạng thái chờ duyệt.', 'INVALID_STATUS');
    }

    exam.status = 'rejected';
    exam.reviewedBy = req.user._id;
    exam.reviewedAt = new Date();
    exam.rejectionReason = reason;
    await exam.save();

    const authorId = exam.author || exam.teacherId;
    await notifyUsers({
      userIds: [authorId],
      type: 'exam_rejected',
      title: 'Đề thi cần chỉnh sửa',
      message: `Đề "${exam.title}" bị từ chối duyệt: ${reason}`,
      link: `/teacher/exams/${exam._id}/edit`,
      metadata: { examId: String(exam._id), status: 'rejected', reason },
    });

    return res.status(200).json({
      exam: {
        ...exam.toJSON(),
        totalQuestions: exam.questions.length,
      },
      message: 'Đã từ chối đề và gửi phản hồi lý do cho giáo viên.',
    });
  })
);

router.post(
  '/exams/:id/remove-from-bank',
  validateObjectId('id'),
  asyncHandler(async (req, res) => {
    const reason = String(req.body?.reason || '').trim();
    if (reason.length < 3) {
      throw new AppError(
        400,
        'Vui lòng nhập lý do gỡ đề khỏi Ngân hàng đề.',
        'VALIDATION_ERROR'
      );
    }

    const exam = await Exam.findById(req.params.id);
    if (!exam) {
      throw new AppError(404, 'Không tìm thấy đề kiểm tra.', 'EXAM_NOT_FOUND');
    }
    if (exam.status !== 'approved') {
      throw new AppError(400, 'Đề này hiện không nằm trên Ngân hàng đề.', 'INVALID_STATUS');
    }

    exam.status = 'rejected';
    exam.reviewedBy = req.user._id;
    exam.reviewedAt = new Date();
    exam.rejectionReason = reason;
    await exam.save();

    const authorId = exam.author || exam.teacherId;
    await notifyUsers({
      userIds: [authorId],
      type: 'exam_removed',
      title: 'Đề thi đã bị gỡ khỏi Ngân hàng đề',
      message: `Đề "${exam.title}" đã bị gỡ khỏi Ngân hàng đề công khai: ${reason}`,
      link: `/teacher/exams/${exam._id}/edit`,
      metadata: { examId: String(exam._id), status: 'rejected', reason },
    });

    return res.status(200).json({
      exam: {
        ...exam.toJSON(),
        totalQuestions: exam.questions.length,
      },
      message: `Đã gỡ "${exam.title}" khỏi Ngân hàng đề.`,
    });
  })
);

export default router;
