import mongoose from 'mongoose';

export const EXAM_STATUS_VALUES = ['private', 'pending', 'approved', 'rejected'];
export const QUESTION_TYPE_VALUES = ['mcq', 'true_false', 'short_answer', 'essay'];

export const mediaSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ['image', 'audio'],
      required: true,
    },
    url: {
      type: String,
      required: true,
      trim: true,
    },
    publicId: {
      type: String,
      trim: true,
      default: '',
    },
    fileName: {
      type: String,
      trim: true,
      default: '',
    },
  },
  { _id: false }
);

export const subQuestionSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      enum: ['a', 'b', 'c', 'd'],
      required: true,
    },
    text: {
      type: String,
      required: [true, 'Nội dung ý đúng/sai không được để trống.'],
      trim: true,
    },
    isTrue: {
      type: Boolean,
      required: true,
    },
  },
  { _id: false }
);

export const optionSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      enum: ['A', 'B', 'C', 'D'],
      required: true,
    },
    text: {
      type: String,
      required: [true, 'Nội dung đáp án không được để trống.'],
      trim: true,
    },
  },
  { _id: false }
);

export function validateFourOptions(arr) {
  if (!Array.isArray(arr) || arr.length < 2 || arr.length > 4) return false;
  const expected = ['A', 'B', 'C', 'D'].slice(0, arr.length).join(',');
  const keys = arr.map((o) => o.key).sort();
  return keys.join(',') === expected;
}

export function validateFourSubQuestions(arr) {
  if (!Array.isArray(arr) || arr.length !== 4) return false;
  const keys = arr.map((s) => s.key).sort();
  return keys.join(',') === 'a,b,c,d';
}

const questionSchema = new mongoose.Schema({
  questionType: {
    type: String,
    enum: QUESTION_TYPE_VALUES,
    default: 'mcq',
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
  },
  explanation: {
    type: String,
    trim: true,
    default: '',
  },
});

const examSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Vui lòng nhập tiêu đề bài kiểm tra.'],
      trim: true,
      maxlength: [200, 'Tiêu đề bài kiểm tra không được vượt quá 200 ký tự.'],
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: [2000, 'Mô tả bài kiểm tra không được vượt quá 2000 ký tự.'],
    },
    subject: {
      type: String,
      trim: true,
      default: '',
      maxlength: [100, 'Tên môn học không được vượt quá 100 ký tự.'],
    },
    grade: {
      type: String,
      trim: true,
      default: '',
      maxlength: [50, 'Khối lớp không được vượt quá 50 ký tự.'],
    },
    teacherId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    status: {
      type: String,
      enum: EXAM_STATUS_VALUES,
      default: 'private',
      index: true,
    },
    submittedForReviewAt: {
      type: Date,
      default: null,
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
    rejectionReason: {
      type: String,
      trim: true,
      default: '',
      maxlength: [1000, 'Lý do từ chối không được vượt quá 1000 ký tự.'],
    },
    duplicateReport: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    classIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Class',
      },
    ],
    durationMinutes: {
      type: Number,
      required: [true, 'Vui lòng nhập thời gian làm bài.'],
      min: [1, 'Thời gian làm bài tối thiểu là 1 phút.'],
      max: [300, 'Thời gian làm bài tối đa là 300 phút.'],
    },
    openAt: {
      type: Date,
      default: null,
    },
    closeAt: {
      type: Date,
      default: null,
    },
    maxAttempts: {
      type: Number,
      default: 1,
      min: [1, 'Số lượt làm bài tối thiểu là 1.'],
      max: [100, 'Số lượt làm bài tối đa là 100.'],
    },
    maxTabSwitches: {
      type: Number,
      default: 0,
      min: [0, 'Giới hạn thoát trang không hợp lệ.'],
      max: [100, 'Giới hạn thoát trang tối đa là 100.'],
    },
    shuffleQuestions: {
      type: Boolean,
      default: false,
    },
    shuffleOptions: {
      type: Boolean,
      default: false,
    },
    allowReview: {
      type: Boolean,
      default: true,
    },
    requireFullscreen: {
      type: Boolean,
      default: true,
    },
    isPublic: {
      type: Boolean,
      default: false,
      index: true,
    },
    questions: {
      type: [questionSchema],
      validate: {
        validator(arr) {
          return Array.isArray(arr) && arr.length >= 1;
        },
        message: 'Đề kiểm tra phải có ít nhất 1 câu hỏi.',
      },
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

examSchema.pre('validate', function syncAuthor(next) {
  if (!this.author && this.teacherId) {
    this.author = this.teacherId;
  }
  next();
});

examSchema.index({ classIds: 1 });
examSchema.index({ status: 1, subject: 1, grade: 1, createdAt: -1 });

export const Exam = mongoose.model('Exam', examSchema);
