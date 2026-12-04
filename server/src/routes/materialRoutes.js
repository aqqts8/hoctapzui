import fs from 'node:fs/promises';
import path from 'node:path';
import express from 'express';
import multer from 'multer';
import { Class } from '../models/Class.js';
import { Material } from '../models/Material.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { createRateLimiter } from '../middleware/rateLimit.js';
import { validateObjectId } from '../middleware/validateObjectId.js';
import {
  MATERIAL_TYPES,
  THPT_GRADES,
  THPT_SUBJECTS,
  normalizeThptGrade,
} from '../constants/thpt.js';
import {
  deleteStoredFile,
  resolveLocalUploadPath,
  uploadFileBuffer,
} from '../services/cloudStorage.js';
import { notifyUsers } from '../services/notificationService.js';
import { resolveTeacherClassIds } from '../utils/classAccess.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { escapeRegex, isValidObjectId } from '../utils/sanitize.js';

const router = express.Router();
const materialUploadLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 60,
  message: 'Bạn tải tệp tài liệu quá nhanh. Vui lòng thử lại sau ít phút.',
});

const ALLOWED_ATTACHMENT_EXTS = new Set([
  '.pdf',
  '.docx',
  '.doc',
  '.pptx',
  '.ppt',
  '.xlsx',
  '.csv',
  '.txt',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

function uploadAttachmentMiddleware(req, res, next) {
  upload.single('attachment')(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
      return next(
        new AppError(400, 'Tệp đính kèm vượt quá dung lượng tối đa 10MB.', 'FILE_TOO_LARGE')
      );
    }
    return next(
      new AppError(400, err.message || 'Không thể tiếp nhận tệp đính kèm.', 'UPLOAD_ERROR')
    );
  });
}

function decodeOriginalFilename(rawName) {
  const name = String(rawName || 'tai-lieu').trim();
  try {
    const decoded = Buffer.from(name, 'latin1').toString('utf8');
    if (decoded && !decoded.includes('\uFFFD')) return decoded;
  } catch {
    // Keep original
  }
  return name;
}

async function saveAttachmentFile(file) {
  if (!file) return null;
  const originalName = decodeOriginalFilename(file.originalname);
  const ext = path.extname(originalName).toLowerCase();
  if (!ALLOWED_ATTACHMENT_EXTS.has(ext)) {
    throw new AppError(
      400,
      `Định dạng tệp "${ext || 'không xác định'}" chưa được hỗ trợ đính kèm.`,
      'UNSUPPORTED_FORMAT'
    );
  }
  const uploaded = await uploadFileBuffer({
    buffer: file.buffer,
    originalName: originalName.slice(0, 200),
    mimeType: file.mimetype || 'application/octet-stream',
    folder: 'materials',
  });
  return {
    fileName: uploaded.fileName.slice(0, 200),
    storedName: uploaded.storedName,
    url: uploaded.url,
    publicId: uploaded.publicId,
    resourceType: uploaded.resourceType,
    storage: uploaded.storage,
    mimeType: uploaded.mimeType,
    size: file.size || uploaded.size,
  };
}

async function removeAttachmentFile(attachment) {
  if (!attachment) return;
  await deleteStoredFile({
    publicId: attachment.publicId,
    resourceType: attachment.resourceType,
    localName: attachment.storedName,
    folder: 'materials',
  });
}

function formatAttachment(attachment) {
  if (!attachment?.fileName) return null;
  return {
    fileName: attachment.fileName,
    url: attachment.url || '',
    publicId: attachment.publicId || '',
    resourceType: attachment.resourceType || '',
    storage: attachment.storage || (attachment.storedName ? 'local' : ''),
    mimeType: attachment.mimeType || 'application/octet-stream',
    size: attachment.size || 0,
  };
}

function parseClassIdsField(raw) {
  if (raw === undefined || raw === null || raw === '') return [];
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    }
    return trimmed
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

function validateSafeUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      throw new Error('Invalid protocol');
    }
    return trimmed;
  } catch {
    throw new AppError(
      400,
      'Đường dẫn tài liệu phải là URL hợp lệ bắt đầu bằng http:// hoặc https://.',
      'VALIDATION_ERROR'
    );
  }
}

function buildFilterConditions({ grade, subject, materialType, search }) {
  const conds = [];
  if (grade && grade !== 'all') {
    conds.push({ grade: normalizeThptGrade(grade, grade) });
  }
  if (subject && subject !== 'all') {
    conds.push({ subject: String(subject).trim() });
  }
  if (materialType && materialType !== 'all') {
    conds.push({ materialType: String(materialType).trim() });
  }
  if (search && String(search).trim()) {
    const rx = new RegExp(escapeRegex(String(search).trim()), 'i');
    conds.push({
      $or: [{ title: rx }, { description: rx }, { subject: rx }, { content: rx }],
    });
  }
  return conds;
}

function formatMaterialForTeacher(material, classStudentCountMap) {
  const classes = (material.classIds || []).map((c) => ({
    _id: c._id,
    name: c.name,
    grade: c.grade || '',
    subject: c.subject || '',
    joinCode: c.joinCode,
  }));

  const targetStudentIds = new Set();
  classes.forEach((c) => {
    const stIds = classStudentCountMap.get(String(c._id)) || [];
    stIds.forEach((id) => targetStudentIds.add(String(id)));
  });

  const readCount = (material.readBy || []).filter((e) =>
    targetStudentIds.has(String(e.studentId))
  ).length;
  const completedCount = (material.completedBy || []).filter((e) =>
    targetStudentIds.has(String(e.studentId))
  ).length;

  return {
    _id: material._id,
    title: material.title,
    description: material.description || '',
    grade: material.grade,
    subject: material.subject,
    materialType: material.materialType,
    content: material.content || '',
    resourceUrl: material.resourceUrl || '',
    attachment: formatAttachment(material.attachment),
    teacherId: material.teacherId?._id || material.teacherId,
    teacher:
      typeof material.teacherId === 'object' && material.teacherId?.fullName
        ? {
            _id: material.teacherId._id,
            fullName: material.teacherId.fullName,
            email: material.teacherId.email,
          }
        : undefined,
    classIds: classes.map((c) => c._id),
    classes,
    totalStudents: targetStudentIds.size,
    readCount,
    completedCount,
    createdAt: material.createdAt,
    updatedAt: material.updatedAt,
  };
}

function formatMaterialForStudent(material, enrolledClasses, studentId) {
  const enrolledMap = new Map(enrolledClasses.map((c) => [String(c._id), c]));
  const matchingClasses = (material.classIds || [])
    .map((c) => enrolledMap.get(String(c?._id || c)))
    .filter(Boolean)
    .map((c) => ({
      _id: c._id,
      name: c.name,
      grade: c.grade || '',
      subject: c.subject || '',
    }));

  const readEntry = (material.readBy || []).find(
    (e) => String(e.studentId) === String(studentId)
  );
  const completedEntry = (material.completedBy || []).find(
    (e) => String(e.studentId) === String(studentId)
  );

  return {
    _id: material._id,
    title: material.title,
    description: material.description || '',
    grade: material.grade,
    subject: material.subject,
    materialType: material.materialType,
    content: material.content || '',
    resourceUrl: material.resourceUrl || '',
    attachment: formatAttachment(material.attachment),
    teacher:
      typeof material.teacherId === 'object' && material.teacherId?.fullName
        ? {
            _id: material.teacherId._id,
            fullName: material.teacherId.fullName,
            email: material.teacherId.email,
          }
        : undefined,
    classes: matchingClasses,
    classIds: matchingClasses.map((c) => c._id),
    isRead: Boolean(readEntry),
    isCompleted: Boolean(completedEntry),
    completedAt: completedEntry?.at || null,
    createdAt: material.createdAt,
    updatedAt: material.updatedAt,
  };
}

router.get('/meta', authenticate, (_req, res) => {
  return res.status(200).json({
    grades: THPT_GRADES,
    subjects: THPT_SUBJECTS,
    materialTypes: MATERIAL_TYPES,
  });
});

router.get(
  '/',
  authenticate,
  asyncHandler(async (req, res) => {
    const { grade, subject, materialType, classId, search } = req.query;
    if (classId !== undefined && classId !== '' && !isValidObjectId(classId)) {
      throw new AppError(400, 'Mã định danh lớp học không hợp lệ.', 'INVALID_ID');
    }

    const extraConds = buildFilterConditions({ grade, subject, materialType, search });

    if (req.user.role === 'teacher') {
      const baseConds = [{ teacherId: req.user._id }, ...extraConds];
      if (classId) baseConds.push({ classIds: classId });
      const filter = baseConds.length === 1 ? baseConds[0] : { $and: baseConds };

      const materials = await Material.find(filter)
        .populate('classIds', '_id name grade subject joinCode students')
        .sort({ createdAt: -1 })
        .lean();

      const classStudentCountMap = new Map();
      materials.forEach((m) => {
        (m.classIds || []).forEach((c) => {
          if (c?._id) {
            classStudentCountMap.set(String(c._id), c.students || []);
          }
        });
      });

      return res.status(200).json({
        materials: materials.map((m) => formatMaterialForTeacher(m, classStudentCountMap)),
      });
    }

    // Student list
    const enrolledClasses = await Class.find({ students: req.user._id })
      .select('_id name grade subject')
      .lean();

    if (classId) {
      const isEnrolled = enrolledClasses.some((c) => String(c._id) === String(classId));
      if (!isEnrolled) {
        throw new AppError(403, 'Bạn chưa tham gia lớp học này.', 'FORBIDDEN');
      }
    }

    const targetClassIds = classId ? [classId] : enrolledClasses.map((c) => c._id);
    if (targetClassIds.length === 0) {
      return res.status(200).json({ materials: [] });
    }

    const baseConds = [{ classIds: { $in: targetClassIds } }, ...extraConds];
    const filter = baseConds.length === 1 ? baseConds[0] : { $and: baseConds };

    const materials = await Material.find(filter)
      .populate('teacherId', '_id fullName email')
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      materials: materials.map((m) =>
        formatMaterialForStudent(m, enrolledClasses, req.user._id)
      ),
    });
  })
);

router.post(
  '/',
  authenticate,
  requireRole('teacher'),
  materialUploadLimiter,
  uploadAttachmentMiddleware,
  asyncHandler(async (req, res) => {
    const title = String(req.body?.title || '').trim();
    if (!title) {
      throw new AppError(400, 'Vui lòng nhập tiêu đề tài liệu.', 'VALIDATION_ERROR');
    }

    const grade = normalizeThptGrade(req.body?.grade, '');
    if (!THPT_GRADES.includes(grade)) {
      throw new AppError(
        400,
        'Vui lòng chọn khối lớp hợp lệ (Lớp 10, Lớp 11, Lớp 12 hoặc Ôn thi Tốt nghiệp THPT).',
        'VALIDATION_ERROR'
      );
    }

    const subject = String(req.body?.subject || '').trim();
    if (!subject) {
      throw new AppError(400, 'Vui lòng chọn môn học.', 'VALIDATION_ERROR');
    }

    const materialType = MATERIAL_TYPES.includes(req.body?.materialType)
      ? req.body.materialType
      : 'Tóm tắt lý thuyết';
    const description = String(req.body?.description || '').trim();
    const content = String(req.body?.content || '').trim();
    const resourceUrl = validateSafeUrl(req.body?.resourceUrl);
    const rawClassIds = parseClassIdsField(req.body?.classIds);
    const classIds = await resolveTeacherClassIds(rawClassIds, req.user._id);

    if (classIds.length === 0) {
      throw new AppError(400, 'Vui lòng chọn ít nhất 1 lớp học áp dụng.', 'VALIDATION_ERROR');
    }

    const attachment = await saveAttachmentFile(req.file);

    if (!content && !resourceUrl && !attachment) {
      throw new AppError(
        400,
        'Vui lòng nhập nội dung tài liệu, đường dẫn URL hoặc tải tệp đính kèm.',
        'VALIDATION_ERROR'
      );
    }

    let created;
    try {
      created = await Material.create({
        title,
        description,
        grade,
        subject,
        materialType,
        content,
        resourceUrl,
        attachment,
        teacherId: req.user._id,
        classIds,
      });
    } catch (err) {
      await removeAttachmentFile(attachment);
      throw err;
    }

    await created.populate('classIds', '_id name grade subject joinCode students');
    const createdObj = created.toJSON();
    const classStudentMap = new Map(
      (created.classIds || []).map((c) => [String(c._id), c.students || []])
    );

    const studentIds = [];
    for (const cls of created.classIds || []) {
      for (const sid of cls.students || []) {
        studentIds.push(sid);
      }
    }
    await notifyUsers({
      userIds: studentIds,
      type: 'material',
      title: 'Tài liệu học tập mới',
      message: `${req.user.fullName} đã đăng tài liệu "${created.title}" (${created.subject}).`,
      link: `/student/materials/${created._id}`,
      metadata: {
        materialId: String(created._id),
        subject: created.subject,
        grade: created.grade,
      },
    });

    return res.status(201).json({
      material: formatMaterialForTeacher({ ...createdObj, classIds: created.classIds }, classStudentMap),
      message: 'Đăng tài liệu học tập thành công.',
    });
  })
);

router.get(
  '/:id',
  authenticate,
  validateObjectId('id'),
  asyncHandler(async (req, res) => {
    const material = await Material.findById(req.params.id).populate(
      'teacherId',
      '_id fullName email'
    );
    if (!material) {
      throw new AppError(404, 'Không tìm thấy tài liệu học tập.', 'MATERIAL_NOT_FOUND');
    }

    if (req.user.role === 'teacher') {
      if (!material.teacherId._id.equals(req.user._id)) {
        throw new AppError(403, 'Bạn không có quyền truy cập tài liệu này.', 'FORBIDDEN');
      }

      await material.populate({
        path: 'classIds',
        select: '_id name grade subject joinCode students',
        populate: { path: 'students', select: '_id fullName email' },
      });

      const readMap = new Map(
        (material.readBy || []).map((e) => [String(e.studentId), e.at])
      );
      const completedMap = new Map(
        (material.completedBy || []).map((e) => [String(e.studentId), e.at])
      );

      const seenStudents = new Set();
      const studentsProgress = [];
      const classStudentMap = new Map();

      (material.classIds || []).forEach((cls) => {
        const stuList = cls.students || [];
        classStudentMap.set(
          String(cls._id),
          stuList.map((s) => s._id)
        );
        stuList.forEach((st) => {
          const sid = String(st._id);
          if (seenStudents.has(sid)) return;
          seenStudents.add(sid);
          studentsProgress.push({
            _id: st._id,
            fullName: st.fullName,
            email: st.email,
            className: cls.name,
            isRead: readMap.has(sid),
            readAt: readMap.get(sid) || null,
            isCompleted: completedMap.has(sid),
            completedAt: completedMap.get(sid) || null,
          });
        });
      });

      studentsProgress.sort((a, b) => a.fullName.localeCompare(b.fullName, 'vi'));

      return res.status(200).json({
        material: {
          ...formatMaterialForTeacher(material.toObject(), classStudentMap),
          studentsProgress,
        },
      });
    }

    // Student detail: verify enrollment and log readBy
    const enrolledClasses = await Class.find({
      _id: { $in: material.classIds },
      students: req.user._id,
    })
      .select('_id name grade subject')
      .lean();

    if (enrolledClasses.length === 0) {
      throw new AppError(403, 'Bạn không thuộc lớp được chia sẻ tài liệu này.', 'FORBIDDEN');
    }

    const now = new Date();
    const alreadyRead = material.readBy.some((e) => e.studentId.equals(req.user._id));
    if (!alreadyRead) {
      await Material.findByIdAndUpdate(material._id, {
        $push: { readBy: { studentId: req.user._id, at: now } },
      });
      material.readBy.push({ studentId: req.user._id, at: now });
    }

    return res.status(200).json({
      material: formatMaterialForStudent(material.toObject(), enrolledClasses, req.user._id),
    });
  })
);

router.put(
  '/:id',
  authenticate,
  requireRole('teacher'),
  materialUploadLimiter,
  validateObjectId('id'),
  uploadAttachmentMiddleware,
  asyncHandler(async (req, res) => {
    const material = await Material.findById(req.params.id);
    if (!material) {
      throw new AppError(404, 'Không tìm thấy tài liệu học tập.', 'MATERIAL_NOT_FOUND');
    }
    if (!material.teacherId.equals(req.user._id)) {
      throw new AppError(403, 'Bạn không có quyền chỉnh sửa tài liệu này.', 'FORBIDDEN');
    }

    const title = String(req.body?.title ?? material.title).trim();
    if (!title) {
      throw new AppError(400, 'Vui lòng nhập tiêu đề tài liệu.', 'VALIDATION_ERROR');
    }

    const grade =
      req.body?.grade !== undefined
        ? normalizeThptGrade(req.body.grade, material.grade)
        : material.grade;
    if (!THPT_GRADES.includes(grade)) {
      throw new AppError(400, 'Khối lớp tài liệu không hợp lệ.', 'VALIDATION_ERROR');
    }

    const subject = String(req.body?.subject ?? material.subject).trim();
    if (!subject) {
      throw new AppError(400, 'Vui lòng chọn môn học.', 'VALIDATION_ERROR');
    }

    const materialType =
      req.body?.materialType !== undefined && MATERIAL_TYPES.includes(req.body.materialType)
        ? req.body.materialType
        : material.materialType;
    const description =
      req.body?.description !== undefined
        ? String(req.body.description).trim()
        : material.description;
    const content =
      req.body?.content !== undefined ? String(req.body.content).trim() : material.content;
    const resourceUrl =
      req.body?.resourceUrl !== undefined
        ? validateSafeUrl(req.body.resourceUrl)
        : material.resourceUrl;
    const classIds =
      req.body?.classIds !== undefined
        ? await resolveTeacherClassIds(parseClassIdsField(req.body.classIds), req.user._id)
        : material.classIds;

    if (classIds.length === 0) {
      throw new AppError(400, 'Vui lòng chọn ít nhất 1 lớp học áp dụng.', 'VALIDATION_ERROR');
    }

    let nextAttachment = material.attachment;
    if (req.file) {
      const saved = await saveAttachmentFile(req.file);
      await removeAttachmentFile(material.attachment);
      nextAttachment = saved;
    } else if (req.body?.removeAttachment === 'true' || req.body?.removeAttachment === true) {
      await removeAttachmentFile(material.attachment);
      nextAttachment = null;
    }

    Object.assign(material, {
      title,
      description,
      grade,
      subject,
      materialType,
      content,
      resourceUrl,
      attachment: nextAttachment,
      classIds,
    });
    await material.save();
    await material.populate('classIds', '_id name grade subject joinCode students');

    const classStudentMap = new Map(
      (material.classIds || []).map((c) => [String(c._id), c.students || []])
    );

    return res.status(200).json({
      material: formatMaterialForTeacher(material.toObject(), classStudentMap),
      message: 'Cập nhật tài liệu học tập thành công.',
    });
  })
);

router.delete(
  '/:id',
  authenticate,
  requireRole('teacher'),
  validateObjectId('id'),
  asyncHandler(async (req, res) => {
    const material = await Material.findById(req.params.id);
    if (!material) {
      throw new AppError(404, 'Không tìm thấy tài liệu học tập.', 'MATERIAL_NOT_FOUND');
    }
    if (!material.teacherId.equals(req.user._id)) {
      throw new AppError(403, 'Bạn không có quyền xóa tài liệu này.', 'FORBIDDEN');
    }

    await removeAttachmentFile(material.attachment);
    await material.deleteOne();
    return res.status(200).json({ message: 'Đã xóa tài liệu học tập.' });
  })
);

router.post(
  '/:id/complete',
  authenticate,
  requireRole('student'),
  validateObjectId('id'),
  asyncHandler(async (req, res) => {
    const material = await Material.findById(req.params.id);
    if (!material) {
      throw new AppError(404, 'Không tìm thấy tài liệu học tập.', 'MATERIAL_NOT_FOUND');
    }

    const isEnrolled = await Class.exists({
      _id: { $in: material.classIds },
      students: req.user._id,
    });
    if (!isEnrolled) {
      throw new AppError(403, 'Bạn không thuộc lớp được chia sẻ tài liệu này.', 'FORBIDDEN');
    }

    const markCompleted = req.body?.completed !== false;
    const now = new Date();

    if (markCompleted) {
      const alreadyRead = material.readBy.some((e) => e.studentId.equals(req.user._id));
      const alreadyDone = material.completedBy.some((e) => e.studentId.equals(req.user._id));
      if (!alreadyRead) {
        material.readBy.push({ studentId: req.user._id, at: now });
      }
      if (!alreadyDone) {
        material.completedBy.push({ studentId: req.user._id, at: now });
      }
      await material.save();
      return res.status(200).json({
        isCompleted: true,
        completedAt: now,
        message: 'Đã đánh dấu hoàn thành tài liệu.',
      });
    }

    await Material.findByIdAndUpdate(material._id, {
      $pull: { completedBy: { studentId: req.user._id } },
    });
    return res.status(200).json({
      isCompleted: false,
      completedAt: null,
      message: 'Đã bỏ đánh dấu hoàn thành.',
    });
  })
);

router.get(
  '/:id/attachment',
  authenticate,
  validateObjectId('id'),
  asyncHandler(async (req, res) => {
    const material = await Material.findById(req.params.id).lean();
    const att = material?.attachment;
    if (!material || (!att?.storedName && !att?.url)) {
      throw new AppError(404, 'Không tìm thấy tệp đính kèm.', 'NOT_FOUND');
    }

    if (req.user.role === 'teacher') {
      if (String(material.teacherId) !== String(req.user._id)) {
        throw new AppError(403, 'Bạn không có quyền tải tệp đính kèm này.', 'FORBIDDEN');
      }
    } else if (req.user.role !== 'admin') {
      const isEnrolled = await Class.exists({
        _id: { $in: material.classIds },
        students: req.user._id,
      });
      if (!isEnrolled) {
        throw new AppError(403, 'Bạn không thuộc lớp được chia sẻ tài liệu này.', 'FORBIDDEN');
      }
    }

    const encodedName = encodeURIComponent(att.fileName || att.storedName || 'tai-lieu');
    const contentType = att.mimeType || 'application/octet-stream';

    if (att.storage === 'cloudinary' || (att.url && /^https?:\/\//i.test(att.url))) {
      const upstream = await fetch(att.url);
      if (!upstream.ok) {
        throw new AppError(502, 'Không thể tải tệp đính kèm từ kho lưu trữ đám mây.', 'STORAGE_FETCH_ERROR');
      }
      const arrayBuf = await upstream.arrayBuffer();
      res.setHeader('Content-Type', upstream.headers.get('content-type') || contentType);
      res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodedName}`);
      return res.status(200).send(Buffer.from(arrayBuf));
    }

    const filePath = resolveLocalUploadPath('materials', att.storedName);
    if (!filePath) {
      throw new AppError(404, 'Không tìm thấy tệp đính kèm.', 'NOT_FOUND');
    }
    try {
      await fs.access(filePath);
    } catch {
      throw new AppError(404, 'Tệp đính kèm không còn tồn tại trên máy chủ.', 'NOT_FOUND');
    }

    res.setHeader('Content-Type', contentType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename*=UTF-8''${encodedName}`
    );
    return res.sendFile(filePath);
  })
);

export default router;

