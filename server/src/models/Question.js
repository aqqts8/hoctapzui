import mongoose from 'mongoose';
import {
  QUESTION_TYPE_VALUES,
  mediaSchema,
  optionSchema,
  subQuestionSchema,
  validateFourOptions,
  validateFourSubQuestions,
} from './Exam.js';
import { COGNITIVE_LEVELS } from '../constants/thpt.js';

export const DIFFICULTY_VALUES = COGNITIVE_LEVELS;
export const SCOPE_VALUES = ['personal', 'system'];
export const SOURCE_TYPE_VALUES = [
  'manual',
  'text',
  'docx',
  'pdf',
  'xlsx',
  'csv',
  'txt',
  'md',
  'json',
  'seed',
  'cloned',
];

const questionBankSchema = new mongoose.Schema(
  {
    questionType: {
      type: String,
      enum: QUESTION_TYPE_VALUES,
      default: 'mcq',
      index: true,
    },
    points: {
      type: Number,
      default: 1,
      min: [0.1, 'Điểm câu hỏi tối thiểu là 0.1.'],
      max: [100, 'Điểm câu hỏi tối đa là 100.'],
    },
    media: {
      type: mediaSchema,
      default: null,
    },
    content: {
      type: String,
      required: [true, 'Nội dung câu hỏi không được để trống.'],
      trim: true,
      maxlength: [5000, 'Nội dung câu hỏi tối đa 5000 ký tự.'],
    },
    options: {
      type: [optionSchema],
      default: undefined,
      validate: {
        validator(arr) {
          if ((this?.questionType || 'mcq') !== 'mcq') return true;
          return validateFourOptions(arr);
        },
        message: 'Mỗi câu hỏi trắc nghiệm phải có từ 2 đến 4 lựa chọn hợp lệ (A, B, ...).',
      },
    },
    correctAnswer: {
      type: String,
      default: null,
      required: [
        function isMcqCorrectRequired() {
          return (this?.questionType || 'mcq') === 'mcq';
        },
        'Vui lòng chọn đáp án đúng cho câu hỏi.',
      ],
      validate: {
        validator(val) {
          if ((this?.questionType || 'mcq') !== 'mcq') {
            return (
              val === null ||
              val === undefined ||
              val === '' ||
              ['A', 'B', 'C', 'D'].includes(val)
            );
          }
          const allowedKeys = Array.isArray(this?.options) && this.options.length >= 2
            ? this.options.map((o) => o.key)
            : ['A', 'B', 'C', 'D'];
          return allowedKeys.includes(val);
        },
        message: 'Vui lòng chọn đáp án đúng cho câu hỏi.',
      },
    },
    subQuestions: {
      type: [subQuestionSchema],
      default: undefined,
      validate: {
        validator(arr) {
          if ((this?.questionType || 'mcq') !== 'true_false') return true;
          return validateFourSubQuestions(arr);
        },
        message: 'Câu hỏi Đúng/Sai phải có đúng 4 ý a, b, c, d.',
      },
    },
    correctText: {
      type: String,
      trim: true,
      default: '',
      validate: {
        validator(val) {
          if ((this?.questionType || 'mcq') !== 'short_answer') return true;
          return typeof val === 'string' && val.trim().length > 0;
        },
        message: 'Vui lòng nhập đáp án đúng cho câu hỏi trả lời ngắn.',
      },
    },
    acceptedAnswers: {
      type: [String],
      default: [],
    },
    sampleAnswer: {
      type: String,
      trim: true,
      default: '',
      maxlength: [5000, 'Đáp án mẫu tối đa 5000 ký tự.'],
    },
    explanation: {
      type: String,
      trim: true,
      default: '',
      maxlength: [3000, 'Giải thích tối đa 3000 ký tự.'],
    },
    subject: {
      type: String,
      required: [true, 'Vui lòng chọn môn học.'],
      trim: true,
      default: 'Toán học',
      maxlength: [100, 'Tên môn học tối đa 100 ký tự.'],
      index: true,
    },
    grade: {
      type: String,
      trim: true,
      default: 'Lớp 12',
      maxlength: [50, 'Khối lớp tối đa 50 ký tự.'],
      index: true,
    },
    topic: {
      type: String,
      trim: true,
      default: '',
      maxlength: [150, 'Chủ đề tối đa 150 ký tự.'],
    },
    difficulty: {
      type: String,
      enum: DIFFICULTY_VALUES,
      default: 'thong_hieu',
      index: true,
    },
    tags: {
      type: [String],
      default: [],
    },
    scope: {
      type: String,
      enum: SCOPE_VALUES,
      default: 'personal',
      index: true,
    },
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    sourceType: {
      type: String,
      enum: SOURCE_TYPE_VALUES,
      default: 'manual',
    },
    sourceFileName: {
      type: String,
      trim: true,
      default: '',
      maxlength: [255, 'Tên tệp nguồn tối đa 255 ký tự.'],
    },
    seedKey: {
      type: String,
      trim: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

questionBankSchema.index({ scope: 1, ownerId: 1, subject: 1, grade: 1, difficulty: 1 });
questionBankSchema.index({ scope: 1, subject: 1, grade: 1, createdAt: -1 });
questionBankSchema.index({ seedKey: 1 }, { unique: true, sparse: true });

export const Question = mongoose.model('Question', questionBankSchema);
