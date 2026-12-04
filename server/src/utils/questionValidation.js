import { AppError } from './errors.js';
import { isValidObjectId } from './sanitize.js';
import {
  THPT_SUBJECTS,
  normalizeCognitiveLevel,
  normalizeThptGrade,
} from '../constants/thpt.js';

const REQUIRED_KEYS = ['A', 'B', 'C', 'D'];
const TRUE_FALSE_KEYS = ['a', 'b', 'c', 'd'];
const QUESTION_TYPES = ['mcq', 'true_false', 'short_answer', 'essay'];

export const DEFAULT_SUBJECTS = THPT_SUBJECTS;

function normalizeQuestionPoints(rawPoints, num) {
  if (rawPoints === undefined || rawPoints === null || rawPoints === '') {
    return 1;
  }
  const pts = Number(rawPoints);
  if (!Number.isFinite(pts) || pts < 0.1 || pts > 100) {
    throw new AppError(400, `Câu ${num} phải có điểm số từ 0.1 đến 100.`, 'VALIDATION_ERROR');
  }
  return Math.round(pts * 100) / 100;
}

function normalizeQuestionMedia(rawMedia, num) {
  if (rawMedia === undefined || rawMedia === null) {
    return null;
  }
  if (typeof rawMedia !== 'object' || Array.isArray(rawMedia)) {
    throw new AppError(400, `Câu ${num} có dữ liệu media không hợp lệ.`, 'VALIDATION_ERROR');
  }
  const url = String(rawMedia.url || '').trim();
  if (!url) {
    return null;
  }
  const type = String(rawMedia.type || '').trim().toLowerCase();
  if (type !== 'image' && type !== 'audio') {
    throw new AppError(400, `Câu ${num} chỉ hỗ trợ đính kèm hình ảnh hoặc âm thanh.`, 'VALIDATION_ERROR');
  }
  if (!/^(\/|https?:\/\/)/i.test(url)) {
    throw new AppError(400, `Câu ${num} có đường dẫn media không hợp lệ.`, 'VALIDATION_ERROR');
  }
  return {
    type,
    url: url.slice(0, 1000),
    publicId: String(rawMedia.publicId || '').trim().slice(0, 500),
    fileName: String(rawMedia.fileName || '').trim().slice(0, 255),
  };
}

export function normalizeDifficulty(raw, fallback = 'thong_hieu') {
  return normalizeCognitiveLevel(raw, fallback);
}

export function normalizeTags(rawTags) {
  if (Array.isArray(rawTags)) {
    return [
      ...new Set(
        rawTags
          .map((t) => String(t || '').trim())
          .filter(Boolean)
          .slice(0, 15)
      ),
    ];
  }
  if (typeof rawTags === 'string') {
    return [
      ...new Set(
        rawTags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
          .slice(0, 15)
      ),
    ];
  }
  return [];
}

export function validateAndNormalizeSingleQuestion(q, num = 1) {
  const content = String(q?.content || '').trim();
  if (!content) {
    throw new AppError(400, `Câu ${num} không được để trống nội dung.`, 'VALIDATION_ERROR');
  }

  const rawType = q?.questionType;
  const questionType =
    rawType === undefined || rawType === null || rawType === ''
      ? 'mcq'
      : String(rawType).trim();
  if (!QUESTION_TYPES.includes(questionType)) {
    throw new AppError(400, `Câu ${num} có loại câu hỏi không hợp lệ.`, 'VALIDATION_ERROR');
  }

  const points = normalizeQuestionPoints(q?.points, num);
  const media = normalizeQuestionMedia(q?.media, num);
  const explanation = String(q?.explanation || '').trim();
  const base = {
    ...(q?._id && isValidObjectId(q._id) ? { _id: q._id } : {}),
    questionType,
    points,
    media,
    content,
    explanation,
  };

  if (questionType === 'mcq') {
    if (!Array.isArray(q?.options) || q.options.length < 2 || q.options.length > 4) {
      throw new AppError(400, `Câu ${num} phải có từ 2 đến 4 đáp án hợp lệ.`, 'VALIDATION_ERROR');
    }

    const expectedKeys = REQUIRED_KEYS.slice(0, q.options.length);
    const optMap = new Map();
    for (const opt of q.options) {
      const key = String(opt?.key || '').trim().toUpperCase();
      const text = String(opt?.text || '').trim();
      if (!expectedKeys.includes(key) || !text) {
        throw new AppError(
          400,
          `Câu ${num} có đáp án không hợp lệ hoặc bị bỏ trống.`,
          'VALIDATION_ERROR'
        );
      }
      optMap.set(key, text);
    }

    if (expectedKeys.some((k) => !optMap.has(k))) {
      throw new AppError(
        400,
        `Câu ${num} phải có đủ các lựa chọn ${expectedKeys.join(', ')}.`,
        'VALIDATION_ERROR'
      );
    }

    const correctAnswer = String(q?.correctAnswer || '').trim().toUpperCase();
    if (!expectedKeys.includes(correctAnswer)) {
      throw new AppError(400, `Câu ${num} thiếu đáp án đúng hợp lệ.`, 'VALIDATION_ERROR');
    }

    return {
      ...base,
      options: expectedKeys.map((key) => ({ key, text: optMap.get(key) })),
      correctAnswer,
      subQuestions: [],
      correctText: '',
      acceptedAnswers: [],
      sampleAnswer: '',
    };
  }

  if (questionType === 'true_false') {
    if (!Array.isArray(q?.subQuestions) || q.subQuestions.length !== 4) {
      throw new AppError(400, `Câu ${num} (Đúng/Sai) phải có đúng 4 ý a, b, c, d.`, 'VALIDATION_ERROR');
    }

    const subMap = new Map();
    for (const item of q.subQuestions) {
      const key = String(item?.key || '').trim().toLowerCase();
      const text = String(item?.text || '').trim();
      if (!TRUE_FALSE_KEYS.includes(key) || !text) {
        throw new AppError(
          400,
          `Câu ${num} có ý Đúng/Sai không hợp lệ hoặc bị bỏ trống nội dung.`,
          'VALIDATION_ERROR'
        );
      }
      if (typeof item?.isTrue !== 'boolean') {
        throw new AppError(
          400,
          `Câu ${num} ý ${key}) phải có đáp án Đúng hoặc Sai.`,
          'VALIDATION_ERROR'
        );
      }
      subMap.set(key, { key, text, isTrue: item.isTrue });
    }

    if (TRUE_FALSE_KEYS.some((k) => !subMap.has(k))) {
      throw new AppError(400, `Câu ${num} phải có đủ 4 ý a, b, c, d.`, 'VALIDATION_ERROR');
    }

    return {
      ...base,
      options: [],
      correctAnswer: null,
      subQuestions: TRUE_FALSE_KEYS.map((key) => subMap.get(key)),
      correctText: '',
      acceptedAnswers: [],
      sampleAnswer: '',
    };
  }

  if (questionType === 'short_answer') {
    const correctText = String(q?.correctText ?? '').trim();
    if (!correctText) {
      throw new AppError(
        400,
        `Câu ${num} (Trả lời ngắn) không được để trống đáp án đúng.`,
        'VALIDATION_ERROR'
      );
    }

    const rawAccepted = Array.isArray(q?.acceptedAnswers)
      ? q.acceptedAnswers
      : typeof q?.acceptedAnswers === 'string' && q.acceptedAnswers.trim()
        ? q.acceptedAnswers.split(/\r?\n|;/)
        : [];
    const acceptedAnswers = [
      ...new Set(rawAccepted.map((ans) => String(ans || '').trim()).filter(Boolean)),
    ].slice(0, 20);

    return {
      ...base,
      options: [],
      correctAnswer: null,
      subQuestions: [],
      correctText,
      acceptedAnswers,
      sampleAnswer: '',
    };
  }

  // questionType === 'essay'
  return {
    ...base,
    options: [],
    correctAnswer: null,
    subQuestions: [],
    correctText: '',
    acceptedAnswers: [],
    sampleAnswer: String(q?.sampleAnswer || '').trim(),
  };
}

export function validateAndNormalizeQuestions(
  rawQuestions,
  emptyMessage = 'Đề kiểm tra phải có ít nhất 1 câu hỏi.'
) {
  if (!Array.isArray(rawQuestions) || rawQuestions.length === 0) {
    throw new AppError(400, emptyMessage, 'VALIDATION_ERROR');
  }
  return rawQuestions.map((q, idx) => validateAndNormalizeSingleQuestion(q, idx + 1));
}

export function validateAndNormalizeBankQuestion(raw, defaults = {}, index = 0) {
  const core = validateAndNormalizeSingleQuestion(raw, index + 1);
  delete core._id;

  const subject = String(raw?.subject ?? defaults.subject ?? 'Toán học').trim();
  if (!subject) {
    throw new AppError(400, `Câu ${index + 1}: Vui lòng chọn môn học.`, 'VALIDATION_ERROR');
  }

  const grade = normalizeThptGrade(raw?.grade ?? defaults.grade ?? 'Lớp 12', 'Lớp 12');
  const topic = String(raw?.topic ?? defaults.topic ?? '').trim();
  const difficulty = normalizeCognitiveLevel(
    raw?.difficulty ?? defaults.difficulty,
    'thong_hieu'
  );
  const tags = normalizeTags(raw?.tags ?? defaults.tags);

  return {
    ...core,
    subject: subject.slice(0, 100),
    grade: grade.slice(0, 50),
    topic: topic.slice(0, 150),
    difficulty,
    tags,
  };
}
