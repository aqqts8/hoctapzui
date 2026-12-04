import express from 'express';
import { Class } from '../models/Class.js';
import { Exam } from '../models/Exam.js';
import { User } from '../models/User.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validateObjectId } from '../middleware/validateObjectId.js';
import { normalizeThptGrade } from '../constants/thpt.js';
import { buildClassGradebookCsv } from '../services/resultsService.js';
import { AppError, asyncHandler } from '../utils/errors.js';

const router = express.Router();

function formatTeacherSummary(teacherDoc) {
  if (!teacherDoc) return null;
  return {
    _id: teacherDoc._id,
    fullName: teacherDoc.fullName,
    email: teacherDoc.email,
    school: teacherDoc.school || '',
  };
}

function formatClassBase(cls, teacherDoc, examsCount = 0, viewerId = null) {
  const teacher = formatTeacherSummary(teacherDoc);
  const ownerId = teacher ? teacher._id : cls.teacherId;
  const coTeachers = Array.isArray(cls.coTeacherIds)
    ? cls.coTeacherIds
        .map((t) => (typeof t === 'object' && t?.fullName ? formatTeacherSummary(t) : null))
        .filter(Boolean)
    : [];

  return {
    _id: cls._id,
    name: cls.name,
    grade: cls.grade || '',
    subject: cls.subject || '',
    description: cls.description || '',
    joinCode: cls.joinCode,
    teacherId: ownerId,
    teacher,
    coTeachers,
    isOwner: viewerId ? String(ownerId) === String(viewerId) : false,
    studentsCount: Array.isArray(cls.students) ? cls.students.length : 0,
    examsCount,
    createdAt: cls.createdAt,
    updatedAt: cls.updatedAt,
  };
}

function hasTeacherAccess(cls, userId) {
  const ownerId = cls.teacherId?._id || cls.teacherId;
  if (String(ownerId) === String(userId)) return true;
  return (cls.coTeacherIds || []).some(
    (id) => String(id?._id || id) === String(userId)
  );
}

async function getExamCountByClassIds(classIds) {
  if (classIds.length === 0) return new Map();
  const agg = await Exam.aggregate([
    { $match: { classIds: { $in: classIds } } },
    { $unwind: '$classIds' },
    { $match: { classIds: { $in: classIds } } },
    { $group: { _id: '$classIds', count: { $sum: 1 } } },
  ]);
  return new Map(agg.map((row) => [String(row._id), row.count]));
}

router.post(
  '/',
  authenticate,
  requireRole('teacher'),
  asyncHandler(async (req, res) => {
    const name = String(req.body?.name || '').trim();
    const grade = normalizeThptGrade(req.body?.grade, 'Lớp 12');
    const subject = String(req.body?.subject || '').trim();
    const description = String(req.body?.description || '').trim();

    if (!name) {
      throw new AppError(400, 'Vui lòng nhập tên lớp học.', 'VALIDATION_ERROR');
    }

    const joinCode = await Class.generateUniqueJoinCode();
    const created = await Class.create({
      name,
      grade,
      subject,
      description,
      joinCode,
      teacherId: req.user._id,
      coTeacherIds: [],
      students: [],
    });

    return res.status(201).json({
      class: formatClassBase(created, req.user, 0, req.user._id),
      message: 'Tạo lớp học thành công.',
    });
  })
);

router.get(
  '/',
  authenticate,
  asyncHandler(async (req, res) => {
    const filter =
      req.user.role === 'teacher'
        ? { $or: [{ teacherId: req.user._id }, { coTeacherIds: req.user._id }] }
        : { students: req.user._id };

    const classes = await Class.find(filter)
      .populate('teacherId', '_id fullName email school')
      .populate('coTeacherIds', '_id fullName email school')
      .sort({ createdAt: -1 })
      .lean();

    const examCounts = await getExamCountByClassIds(classes.map((c) => c._id));
    const formatted = classes.map((cls) =>
      formatClassBase(
        cls,
        cls.teacherId,
        examCounts.get(String(cls._id)) || 0,
        req.user._id
      )
    );

    return res.status(200).json({ classes: formatted });
  })
);

router.post(
  '/join',
  authenticate,
  requireRole('student'),
  asyncHandler(async (req, res) => {
    const joinCode = String(req.body?.joinCode || '').trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(joinCode)) {
      throw new AppError(400, 'Mã tham gia lớp phải gồm 6 ký tự chữ hoặc số.', 'VALIDATION_ERROR');
    }

    const cls = await Class.findOne({ joinCode }).populate('teacherId', '_id fullName email school');
    if (!cls) {
      throw new AppError(404, 'Không tìm thấy lớp học với mã tham gia này.', 'CLASS_NOT_FOUND');
    }

    const alreadyJoined = cls.students.some((id) => id.equals(req.user._id));
    if (alreadyJoined) {
      throw new AppError(409, 'Bạn đã tham gia lớp học này rồi.', 'ALREADY_ENROLLED');
    }

    const updated = await Class.findByIdAndUpdate(
      cls._id,
      { $addToSet: { students: req.user._id } },
      { new: true }
    )
      .populate('teacherId', '_id fullName email school')
      .lean();

    const examsCount = await Exam.countDocuments({ classIds: cls._id });

    return res.status(200).json({
      class: formatClassBase(updated, updated.teacherId, examsCount, req.user._id),
      message: `Tham gia lớp "${updated.name}" thành công.`,
    });
  })
);

router.get(
  '/:id',
  authenticate,
  validateObjectId('id'),
  asyncHandler(async (req, res) => {
    const cls = await Class.findById(req.params.id)
      .populate('teacherId', '_id fullName email school')
      .populate('coTeacherIds', '_id fullName email school');
    if (!cls) {
      throw new AppError(404, 'Không tìm thấy lớp học.', 'CLASS_NOT_FOUND');
    }

    const isTeacherMember =
      req.user.role === 'teacher' && hasTeacherAccess(cls, req.user._id);
    const isEnrolledStudent =
      req.user.role === 'student' && cls.students.some((id) => id.equals(req.user._id));

    if (!isTeacherMember && !isEnrolledStudent) {
      throw new AppError(403, 'Bạn không có quyền truy cập lớp học này.', 'FORBIDDEN');
    }

    const examsCount = await Exam.countDocuments({ classIds: cls._id });
    const base = formatClassBase(cls, cls.teacherId, examsCount, req.user._id);

    if (isTeacherMember) {
      await cls.populate('students', '_id fullName email phone className school createdAt');
      const students = [...cls.students]
        .map((st) => ({
          _id: st._id,
          fullName: st.fullName,
          email: st.email,
          phone: st.phone || '',
          className: st.className || '',
          school: st.school || '',
          createdAt: st.createdAt,
        }))
        .sort((a, b) => a.fullName.localeCompare(b.fullName, 'vi'));

      return res.status(200).json({
        class: { ...base, students },
      });
    }

    return res.status(200).json({ class: base });
  })
);

router.put(
  '/:id',
  authenticate,
  requireRole('teacher'),
  validateObjectId('id'),
  asyncHandler(async (req, res) => {
    const cls = await Class.findById(req.params.id);
    if (!cls) {
      throw new AppError(404, 'Không tìm thấy lớp học.', 'CLASS_NOT_FOUND');
    }
    if (!cls.teacherId.equals(req.user._id)) {
      throw new AppError(403, 'Chỉ giáo viên quản lý lớp mới có quyền chỉnh sửa lớp học này.', 'FORBIDDEN');
    }

    const name = String(req.body?.name ?? cls.name).trim();
    if (!name) {
      throw new AppError(400, 'Vui lòng nhập tên lớp học.', 'VALIDATION_ERROR');
    }

    cls.name = name;
    if (req.body?.grade !== undefined) cls.grade = normalizeThptGrade(req.body.grade, cls.grade);
    if (req.body?.subject !== undefined) cls.subject = String(req.body.subject).trim();
    if (req.body?.description !== undefined) cls.description = String(req.body.description).trim();
    await cls.save();
    await cls.populate('coTeacherIds', '_id fullName email school');

    const examsCount = await Exam.countDocuments({ classIds: cls._id });
    return res.status(200).json({
      class: formatClassBase(cls, req.user, examsCount, req.user._id),
      message: 'Cập nhật lớp học thành công.',
    });
  })
);

router.post(
  '/:id/co-teachers',
  authenticate,
  requireRole('teacher'),
  validateObjectId('id'),
  asyncHandler(async (req, res) => {
    const cls = await Class.findById(req.params.id);
    if (!cls) {
      throw new AppError(404, 'Không tìm thấy lớp học.', 'CLASS_NOT_FOUND');
    }
    if (!cls.teacherId.equals(req.user._id)) {
      throw new AppError(403, 'Chỉ giáo viên quản lý lớp mới có quyền thêm giáo viên bộ môn.', 'FORBIDDEN');
    }

    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!email) {
      throw new AppError(400, 'Vui lòng nhập email giáo viên bộ môn.', 'VALIDATION_ERROR');
    }

    const coTeacher = await User.findOne({ email, role: 'teacher' });
    if (!coTeacher) {
      throw new AppError(404, 'Không tìm thấy tài khoản giáo viên với email này.', 'TEACHER_NOT_FOUND');
    }
    if (coTeacher._id.equals(cls.teacherId)) {
      throw new AppError(400, 'Bạn đã là giáo viên quản lý lớp này.', 'VALIDATION_ERROR');
    }

    await Class.findByIdAndUpdate(cls._id, {
      $addToSet: { coTeacherIds: coTeacher._id },
    });

    const updated = await Class.findById(cls._id)
      .populate('teacherId', '_id fullName email school')
      .populate('coTeacherIds', '_id fullName email school')
      .lean();
    const examsCount = await Exam.countDocuments({ classIds: cls._id });

    return res.status(200).json({
      class: formatClassBase(updated, updated.teacherId, examsCount, req.user._id),
      message: `Đã thêm giáo viên ${coTeacher.fullName} vào lớp học.`,
    });
  })
);

router.delete(
  '/:id/co-teachers/:teacherId',
  authenticate,
  requireRole('teacher'),
  validateObjectId('id', 'teacherId'),
  asyncHandler(async (req, res) => {
    const cls = await Class.findById(req.params.id);
    if (!cls) {
      throw new AppError(404, 'Không tìm thấy lớp học.', 'CLASS_NOT_FOUND');
    }
    if (!cls.teacherId.equals(req.user._id)) {
      throw new AppError(403, 'Chỉ giáo viên quản lý lớp mới có quyền gỡ giáo viên bộ môn.', 'FORBIDDEN');
    }

    await Class.findByIdAndUpdate(cls._id, {
      $pull: { coTeacherIds: req.params.teacherId },
    });

    return res.status(200).json({
      message: 'Đã gỡ giáo viên bộ môn khỏi lớp học.',
    });
  })
);

router.delete(
  '/:id',
  authenticate,
  requireRole('teacher'),
  validateObjectId('id'),
  asyncHandler(async (req, res) => {
    const cls = await Class.findById(req.params.id);
    if (!cls) {
      throw new AppError(404, 'Không tìm thấy lớp học.', 'CLASS_NOT_FOUND');
    }
    if (!cls.teacherId.equals(req.user._id)) {
      throw new AppError(403, 'Chỉ giáo viên quản lý lớp mới có quyền xóa lớp học này.', 'FORBIDDEN');
    }

    await Exam.updateMany({ classIds: cls._id }, { $pull: { classIds: cls._id } });
    await cls.deleteOne();

    return res.status(200).json({
      message: 'Đã xóa lớp học.',
    });
  })
);

router.delete(
  '/:id/students/:studentId',
  authenticate,
  requireRole('teacher'),
  validateObjectId('id', 'studentId'),
  asyncHandler(async (req, res) => {
    const cls = await Class.findById(req.params.id);
    if (!cls) {
      throw new AppError(404, 'Không tìm thấy lớp học.', 'CLASS_NOT_FOUND');
    }
    if (!cls.teacherId.equals(req.user._id)) {
      throw new AppError(403, 'Chỉ giáo viên quản lý lớp mới có quyền xóa học sinh.', 'FORBIDDEN');
    }

    const exists = cls.students.some((id) => String(id) === req.params.studentId);
    if (!exists) {
      throw new AppError(404, 'Học sinh không có trong danh sách lớp này.', 'STUDENT_NOT_IN_CLASS');
    }

    await Class.findByIdAndUpdate(cls._id, {
      $pull: { students: req.params.studentId },
    });

    return res.status(200).json({
      message: 'Đã xóa học sinh khỏi lớp học. Lịch sử làm bài vẫn được lưu giữ.',
    });
  })
);

router.get(
  '/:id/gradebook/export',
  authenticate,
  requireRole('teacher'),
  validateObjectId('id'),
  asyncHandler(async (req, res) => {
    const cls = await Class.findById(req.params.id).lean();
    if (!cls) {
      throw new AppError(404, 'Không tìm thấy lớp học.', 'CLASS_NOT_FOUND');
    }
    if (!hasTeacherAccess(cls, req.user._id)) {
      throw new AppError(403, 'Bạn không có quyền xuất bảng điểm lớp học này.', 'FORBIDDEN');
    }

    const csv = await buildClassGradebookCsv(cls);
    const safeCode = String(cls.joinCode || 'lop').replace(/[^A-Za-z0-9_-]/g, '');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="bang-diem-lop-${safeCode}.csv"`
    );
    return res.status(200).send(Buffer.from(csv, 'utf8'));
  })
);

export default router;
