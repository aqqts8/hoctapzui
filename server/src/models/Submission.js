import mongoose from 'mongoose';

const tabSwitchLogSchema = new mongoose.Schema(
  {
    timestamp: { type: Date, required: true },
    reason: { type: String, trim: true, default: 'visibilitychange' },
  },
  { _id: false }
);

const submissionSchema = new mongoose.Schema(
  {
    examId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Exam',
      required: true,
      index: true,
    },
    classId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Class',
      default: null,
    },
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    isGuest: {
      type: Boolean,
      default: false,
      index: true,
    },
    guestInfo: {
      fullName: { type: String, trim: true, default: '' },
      className: { type: String, trim: true, default: '' },
      school: { type: String, trim: true, default: '' },
    },
    attemptNumber: {
      type: Number,
      required: true,
      min: 1,
    },
    status: {
      type: String,
      enum: ['in_progress', 'submitted', 'auto_submitted'],
      default: 'in_progress',
      index: true,
    },
    startedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    effectiveDeadline: {
      type: Date,
      required: true,
    },
    submittedAt: {
      type: Date,
      default: null,
    },
    durationSeconds: {
      type: Number,
      default: 0,
    },
    questionOrder: [
      {
        type: mongoose.Schema.Types.ObjectId,
        required: true,
      },
    ],
    optionOrders: {
      type: Map,
      of: [String],
      default: {},
    },
    answers: {
      type: Map,
      of: mongoose.Schema.Types.Mixed,
      default: {},
    },
    flaggedQuestions: {
      type: [String],
      default: [],
    },
    tabSwitchCount: {
      type: Number,
      default: 0,
    },
    tabSwitchLogs: {
      type: [tabSwitchLogSchema],
      default: [],
    },
    lastTabSwitchAt: {
      type: Date,
      default: null,
    },
    autoSubmitReason: {
      type: String,
      enum: [null, 'timeout', 'tab_switch_limit'],
      default: null,
    },
    correctCount: {
      type: Number,
      default: 0,
    },
    totalQuestions: {
      type: Number,
      default: 0,
    },
    score: {
      type: Number,
      default: 0,
    },
    gradingStatus: {
      type: String,
      enum: ['auto_graded', 'pending_manual', 'graded'],
      default: 'auto_graded',
      index: true,
    },
    autoScore: {
      type: Number,
      default: 0,
    },
    maxScore: {
      type: Number,
      default: 0,
    },
    manualGrades: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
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

submissionSchema.index(
  { examId: 1, studentId: 1, attemptNumber: 1 },
  { unique: true, partialFilterExpression: { studentId: { $type: 'objectId' } } }
);
submissionSchema.index({ examId: 1, status: 1 });

export const Submission = mongoose.model('Submission', submissionSchema);

