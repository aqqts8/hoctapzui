import express from 'express';
import multer from 'multer';
import mongoose from 'mongoose';
import { Question } from '../models/Question.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { createRateLimiter } from '../middleware/rateLimit.js';
import { validateObjectId } from '../middleware/validateObjectId.js';
import {
  COGNITIVE_LEVELS,
  THPT_GRADES,
  THPT_SUBJECTS,
  normalizeCognitiveLevel,
} from '../constants/thpt.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { escapeRegex, isValidObjectId } from '../utils/sanitize.js';
import { validateAndNormalizeBankQuestion } from '../utils/questionValidation.js';
import { getAiConfigStatus } from '../services/aiQuestionParser.js';
import {
  buildSampleExcelTemplateBuffer,
  importQuestionsFromDocument,
} from '../services/documentImporter.js';

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10 MB
  },
});

function uploadSingleDocument(req, res, next) {
  upload.single('file')(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
      return next(
        new AppError(400, 'Tệp tải lên vượt quá dung lượng tối đa 10MB.', 'FILE_TOO_LARGE')
      );
    }
    return next(
      new AppError(400, err.message || 'Không thể tiếp nhận tệp tải lên.', 'UPLOAD_ERROR')
    );
  });
}

function buildScopeFilter(scope, teacherId) {
  if (scope === 'system') {
    return { scope: 'system' };
  }
  if (scope === 'all') {
    return {
      $or: [{ scope: 'system' }, { scope: 'personal', ownerId: teacherId }],
    };
  }
  return { scope: 'personal', ownerId: teacherId };
}

function buildSearchFilter({ scope, teacherId, subject, grade, difficulty, topic, search }) {
  const conditions = [buildScopeFilter(scope, teacherId)];

  if (subject && subject !== 'all') {
    conditions.push({ subject: String(subject).trim() });
  }
  if (grade && grade !== 'all') {
    conditions.push({ grade: String(grade).trim() });
  }
  if (difficulty) {
    const normalizedDiff = normalizeCognitiveLevel(difficulty, '');
    if (COGNITIVE_LEVELS.includes(normalizedDiff)) {
      conditions.push({ difficulty: normalizedDiff });
    }
  }
  if (topic && String(topic).trim()) {
    const rx = new RegExp(escapeRegex(String(topic).trim()), 'i');
    conditions.push({ topic: rx });
  }
  if (search && String(search).trim()) {
    const rx = new RegExp(escapeRegex(String(search).trim()), 'i');
    conditions.push({
      $or: [{ content: rx }, { topic: rx }, { subject: rx }, { grade: rx }, { tags: rx }],
    });
  }

  return conditions.length === 1 ? conditions[0] : { $and: conditions };
}

const SAMPLE_TEXT_TEMPLATE = `=== MẪU 1: Đánh dấu * trước đáp án đúng ===
Câu 1: Giá trị cực đại của hàm số $y = x^3 - 3x + 2$ bằng bao nhiêu?
A. 0
*B. 4
C. 2
D. -1
Lời giải: $y' = 3x^2 - 3 = 0 \\Leftrightarrow x = \\pm 1$. Giá trị cực đại tại $x = -1$ là $y(-1) = 4$.

=== MẪU 2: Chữ thường a), ghi dòng Chọn / Đáp án & xếp ngang ===
2. Công thức tính chu kỳ dao động nhỏ của con lắc đơn là gì?
a) $T = 2\\pi\\sqrt{\\frac{g}{l}}$    b) $T = 2\\pi\\sqrt{\\frac{l}{g}}$    c) $T = \\frac{1}{2\\pi}\\sqrt{\\frac{g}{l}}$    d) $T = 2\\pi\\frac{l}{g}$
Chọn B

=== MẪU 3: Dùng Bảng Đáp Án ở cuối đề ===
Câu 3: Dung dịch $H_2SO_4$ loãng phản ứng được với kim loại nào sau đây?
(A) Cu
(B) Ag
(C) Zn
(D) Au

Câu 4: Chiến thắng lịch sử Điện Biên Phủ diễn ra vào ngày nào?
A. 19/12/1946    B. 7/5/1954    C. 21/7/1954    D. 30/4/1975

--- BẢNG ĐÁP ÁN ---
3. C   4. B
`;

const SAMPLE_JSON_TEMPLATE = [
  {
    content: 'Nghiệm của phương trình $2^{x-1} = 8$ là:',
    options: [
      { key: 'A', text: '$x = 2$' },
      { key: 'B', text: '$x = 3$' },
      { key: 'C', text: '$x = 4$' },
      { key: 'D', text: '$x = 5$' },
    ],
    correctAnswer: 'C',
    explanation: '$2^{x-1} = 2^3 \\Rightarrow x = 4$.',
    subject: 'Toán học',
    grade: 'Lớp 12',
    topic: 'Hàm số mũ & Logarit',
    difficulty: 'nhan_biet',
  },
];

router.use(authenticate, requireRole('teacher'));

router.get(
  '/meta',
  asyncHandler(async (req, res) => {
    const teacherId = req.user._id;
    const [personalCount, systemCount, subjectStats] = await Promise.all([
      Question.countDocuments({ scope: 'personal', ownerId: teacherId }),
      Question.countDocuments({ scope: 'system' }),
      Question.aggregate([
        {
          $match: {
            $or: [{ scope: 'system' }, { scope: 'personal', ownerId: teacherId }],
          },
        },
        {
          $group: {
            _id: { subject: '$subject', scope: '$scope', difficulty: '$difficulty' },
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    const subjectSet = new Set(THPT_SUBJECTS);
    const bySubject = {};
    for (const row of subjectStats) {
      const subj = row._id?.subject || 'Toán học';
      const sc = row._id?.scope || 'personal';
      const diff = COGNITIVE_LEVELS.includes(row._id?.difficulty)
        ? row._id.difficulty
        : 'thong_hieu';
      subjectSet.add(subj);
      if (!bySubject[subj]) {
        bySubject[subj] = {
          total: 0,
          personal: 0,
          system: 0,
          nhan_biet: 0,
          thong_hieu: 0,
          van_dung: 0,
          van_dung_cao: 0,
        };
      }
      bySubject[subj].total += row.count;
      bySubject[subj][sc] += row.count;
      bySubject[subj][diff] += row.count;
    }

    return res.status(200).json({
      subjects: [...subjectSet],
      grades: THPT_GRADES,
      counts: {
        personal: personalCount,
        system: systemCount,
        total: personalCount + systemCount,
      },
      bySubject,
      aiAvailable: getAiConfigStatus().available,
    });
  })
);

router.get(
  '/template/excel',
  asyncHandler(async (_req, res) => {
    const buf = await buildSampleExcelTemplateBuffer();
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="mau-ngan-hang-cau-hoi-thpt.xlsx"'
    );
    return res.status(200).send(Buffer.from(buf));
  })
);

router.get('/template/text', (_req, res) => {
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="mau-import-thpt.txt"');
  return res.status(200).send(Buffer.from(`\uFEFF${SAMPLE_TEXT_TEMPLATE}`, 'utf8'));
});

router.get('/template/json', (_req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="mau-import-thpt.json"');
  return res.status(200).send(Buffer.from(JSON.stringify(SAMPLE_JSON_TEMPLATE, null, 2), 'utf8'));
});

const parseDocumentLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: 'Bạn phân tích tài liệu quá nhanh. Vui lòng thử lại sau ít phút.',
});

router.post(
  '/parse-document',
  parseDocumentLimiter,
  uploadSingleDocument,
  asyncHandler(async (req, res) => {
    if (!req.file || !req.file.buffer) {
      throw new AppError(400, 'Vui lòng chọn tệp tài liệu để phân tích.', 'MISSING_FILE');
    }

    const mode = ['auto', 'rule', 'ai'].includes(req.body?.mode) ? req.body.mode : 'auto';

    let originalName = req.file.originalname || 'document.txt';
    try {
      const decoded = Buffer.from(originalName, 'latin1').toString('utf8');
      if (decoded && !decoded.includes('\uFFFD')) {
        originalName = decoded;
      }
    } catch {
      // Keep originalName
    }

    const result = await importQuestionsFromDocument({
      buffer: req.file.buffer,
      originalName,
      mode,
    });

    return res.status(200).json(result);
  })
);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const scope = ['personal', 'system', 'all'].includes(req.query.scope)
      ? req.query.scope
      : 'personal';
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
    const skip = (page - 1) * limit;

    const filter = buildSearchFilter({
      scope,
      teacherId: req.user._id,
      subject: req.query.subject,
      grade: req.query.grade,
      difficulty: req.query.difficulty,
      topic: req.query.topic,
      search: req.query.search,
    });

    const [questions, total] = await Promise.all([
      Question.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Question.countDocuments(filter),
    ]);

    return res.status(200).json({
      questions,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
      aiAvailable: getAiConfigStatus().available,
    });
  })
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const normalized = validateAndNormalizeBankQuestion(req.body, {}, 0);
    const created = await Question.create({
      ...normalized,
      scope: 'personal',
      ownerId: req.user._id,
      sourceType: 'manual',
      sourceFileName: '',
    });

    return res.status(201).json({
      question: created.toJSON(),
      message: 'Đã thêm câu hỏi vào ngân hàng cá nhân.',
    });
  })
);

router.post(
  '/bulk',
  asyncHandler(async (req, res) => {
    const rawList = req.body?.questions;
    if (!Array.isArray(rawList) || rawList.length === 0) {
      throw new AppError(400, 'Vui lòng cung cấp danh sách câu hỏi để lưu.', 'VALIDATION_ERROR');
    }
    if (rawList.length > 500) {
      throw new AppError(400, 'Mỗi lần lưu tối đa 500 câu hỏi.', 'VALIDATION_ERROR');
    }

    const defaults = {
      subject: req.body?.subject || 'Toán học',
      grade: req.body?.grade || 'Lớp 12',
      topic: req.body?.topic || '',
      difficulty: req.body?.difficulty || 'thong_hieu',
      tags: req.body?.tags,
    };

    const allowedSources = ['manual', 'text', 'docx', 'pdf', 'xlsx', 'csv', 'txt', 'md', 'json'];
    const sourceType = allowedSources.includes(req.body?.sourceType)
      ? req.body.sourceType
      : 'text';
    const sourceFileName = String(req.body?.sourceFileName || '').trim().slice(0, 255);

    const docs = rawList.map((item, idx) => {
      const normalized = validateAndNormalizeBankQuestion(item, defaults, idx);
      return {
        ...normalized,
        scope: 'personal',
        ownerId: req.user._id,
        sourceType,
        sourceFileName,
      };
    });

    const inserted = await Question.insertMany(docs);

    return res.status(201).json({
      insertedCount: inserted.length,
      questions: inserted.map((q) => q.toJSON()),
      message: `Đã lưu ${inserted.length} câu hỏi vào ngân hàng cá nhân.`,
    });
  })
);

router.post(
  '/draw',
  asyncHandler(async (req, res) => {
    const scope = ['personal', 'system', 'all'].includes(req.body?.scope)
      ? req.body.scope
      : 'all';

    const excludeIds = Array.isArray(req.body?.excludeIds)
      ? req.body.excludeIds
          .filter((id) => isValidObjectId(id))
          .map((id) => new mongoose.Types.ObjectId(id))
      : [];

    const matrix = req.body?.matrix;
    if (matrix && typeof matrix === 'object' && !Array.isArray(matrix)) {
      const totalRequested = COGNITIVE_LEVELS.reduce(
        (sum, lvl) => sum + Math.max(0, Number.parseInt(matrix[lvl], 10) || 0),
        0
      );
      if (totalRequested < 1 || totalRequested > 100) {
        throw new AppError(
          400,
          'Tổng số câu hỏi rút theo ma trận phải từ 1 đến 100.',
          'VALIDATION_ERROR'
        );
      }

      const sampledParts = await Promise.all(
        COGNITIVE_LEVELS.map(async (level) => {
          const levelCount = Math.max(0, Number.parseInt(matrix[level], 10) || 0);
          if (levelCount === 0) return [];

          const baseFilter = buildSearchFilter({
            scope,
            teacherId: req.user._id,
            subject: req.body?.subject,
            grade: req.body?.grade,
            difficulty: level,
            topic: req.body?.topic,
            search: req.body?.search,
          });
          const matchStage =
            excludeIds.length > 0
              ? { $and: [baseFilter, { _id: { $nin: excludeIds } }] }
              : baseFilter;

          return Question.aggregate([
            { $match: matchStage },
            { $sample: { size: levelCount } },
          ]);
        })
      );

      const combined = sampledParts.flat();
      return res.status(200).json({
        questions: combined,
        requestedCount: totalRequested,
        returnedCount: combined.length,
      });
    }

    const count = Number.parseInt(req.body?.count, 10);
    if (!Number.isInteger(count) || count < 1 || count > 100) {
      throw new AppError(400, 'Số câu hỏi rút ngẫu nhiên phải từ 1 đến 100.', 'VALIDATION_ERROR');
    }

    const filter = buildSearchFilter({
      scope,
      teacherId: req.user._id,
      subject: req.body?.subject,
      grade: req.body?.grade,
      difficulty: req.body?.difficulty,
      topic: req.body?.topic,
      search: req.body?.search,
    });

    const matchStage =
      excludeIds.length > 0 ? { $and: [filter, { _id: { $nin: excludeIds } }] } : filter;

    const sampled = await Question.aggregate([
      { $match: matchStage },
      { $sample: { size: count } },
    ]);

    return res.status(200).json({
      questions: sampled,
      requestedCount: count,
      returnedCount: sampled.length,
    });
  })
);

router.post(
  '/copy-to-personal',
  asyncHandler(async (req, res) => {
    const ids = Array.isArray(req.body?.questionIds) ? req.body.questionIds : [];
    const validIds = [...new Set(ids.filter((id) => isValidObjectId(id)))];
    if (validIds.length === 0) {
      throw new AppError(400, 'Vui lòng chọn ít nhất 1 câu hỏi hợp lệ.', 'VALIDATION_ERROR');
    }

    const sourceQuestions = await Question.find({
      _id: { $in: validIds },
      $or: [{ scope: 'system' }, { scope: 'personal', ownerId: req.user._id }],
    }).lean();

    if (sourceQuestions.length === 0) {
      throw new AppError(404, 'Không tìm thấy câu hỏi nguồn hợp lệ.', 'NOT_FOUND');
    }

    const clones = sourceQuestions.map((q) => ({
      content: q.content,
      options: q.options.map((o) => ({ key: o.key, text: o.text })),
      correctAnswer: q.correctAnswer,
      explanation: q.explanation || '',
      subject: q.subject,
      grade: q.grade || 'Lớp 12',
      topic: q.topic || '',
      difficulty: q.difficulty || 'thong_hieu',
      tags: q.tags || [],
      scope: 'personal',
      ownerId: req.user._id,
      sourceType: 'cloned',
      sourceFileName: q.sourceFileName || '',
    }));

    const inserted = await Question.insertMany(clones);
    return res.status(201).json({
      copiedCount: inserted.length,
      questions: inserted.map((q) => q.toJSON()),
      message: `Đã sao chép ${inserted.length} câu hỏi về ngân hàng cá nhân.`,
    });
  })
);

router.post(
  '/bulk-delete',
  asyncHandler(async (req, res) => {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids : [];
    const validIds = [...new Set(ids.filter((id) => isValidObjectId(id)))];
    if (validIds.length === 0) {
      throw new AppError(400, 'Vui lòng chọn ít nhất 1 câu hỏi để xóa.', 'VALIDATION_ERROR');
    }

    const result = await Question.deleteMany({
      _id: { $in: validIds },
      scope: 'personal',
      ownerId: req.user._id,
    });

    return res.status(200).json({
      deletedCount: result.deletedCount || 0,
      message: `Đã xóa ${result.deletedCount || 0} câu hỏi khỏi ngân hàng cá nhân.`,
    });
  })
);

router.put(
  '/:id',
  validateObjectId('id'),
  asyncHandler(async (req, res) => {
    const question = await Question.findById(req.params.id);
    if (!question) {
      throw new AppError(404, 'Không tìm thấy câu hỏi trong ngân hàng.', 'QUESTION_NOT_FOUND');
    }
    if (question.scope !== 'personal' || !question.ownerId?.equals(req.user._id)) {
      throw new AppError(
        403,
        'Bạn chỉ có thể chỉnh sửa câu hỏi trong ngân hàng cá nhân của mình.',
        'FORBIDDEN'
      );
    }

    const normalized = validateAndNormalizeBankQuestion(req.body, {
      subject: question.subject,
      grade: question.grade,
      topic: question.topic,
      difficulty: question.difficulty,
      tags: question.tags,
    });

    Object.assign(question, normalized);
    await question.save();

    return res.status(200).json({
      question: question.toJSON(),
      message: 'Đã cập nhật câu hỏi.',
    });
  })
);

router.delete(
  '/:id',
  validateObjectId('id'),
  asyncHandler(async (req, res) => {
    const question = await Question.findById(req.params.id);
    if (!question) {
      throw new AppError(404, 'Không tìm thấy câu hỏi trong ngân hàng.', 'QUESTION_NOT_FOUND');
    }
    if (question.scope !== 'personal' || !question.ownerId?.equals(req.user._id)) {
      throw new AppError(
        403,
        'Bạn chỉ có thể xóa câu hỏi trong ngân hàng cá nhân của mình.',
        'FORBIDDEN'
      );
    }

    await question.deleteOne();
    return res.status(200).json({
      message: 'Đã xóa câu hỏi khỏi ngân hàng cá nhân.',
    });
  })
);

export default router;
