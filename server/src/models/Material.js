import mongoose from 'mongoose';
import { MATERIAL_TYPES, THPT_GRADES } from '../constants/thpt.js';

const attachmentSchema = new mongoose.Schema(
  {
    fileName: { type: String, trim: true, default: '' },
    storedName: { type: String, trim: true, default: '' },
    url: { type: String, trim: true, default: '' },
    publicId: { type: String, trim: true, default: '' },
    resourceType: { type: String, trim: true, default: '' },
    storage: { type: String, trim: true, default: '' },
    mimeType: { type: String, trim: true, default: '' },
    size: { type: Number, default: 0 },
  },
  { _id: false }
);

const progressEntrySchema = new mongoose.Schema(
  {
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    at: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const materialSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Vui lòng nhập tiêu đề tài liệu.'],
      trim: true,
      maxlength: [200, 'Tiêu đề tài liệu tối đa 200 ký tự.'],
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: [1000, 'Mô tả tài liệu tối đa 1000 ký tự.'],
    },
    grade: {
      type: String,
      enum: {
        values: THPT_GRADES,
        message: 'Khối lớp tài liệu không hợp lệ.',
      },
      required: [true, 'Vui lòng chọn khối lớp.'],
      index: true,
    },
    subject: {
      type: String,
      required: [true, 'Vui lòng chọn môn học.'],
      trim: true,
      maxlength: [100, 'Tên môn học tối đa 100 ký tự.'],
      index: true,
    },
    materialType: {
      type: String,
      enum: {
        values: MATERIAL_TYPES,
        message: 'Loại tài liệu không hợp lệ.',
      },
      default: 'Tóm tắt lý thuyết',
      index: true,
    },
    content: {
      type: String,
      trim: true,
      default: '',
      maxlength: [40000, 'Nội dung tài liệu tối đa 40000 ký tự.'],
    },
    resourceUrl: {
      type: String,
      trim: true,
      default: '',
      maxlength: [1000, 'Đường dẫn tài liệu tối đa 1000 ký tự.'],
    },
    attachment: {
      type: attachmentSchema,
      default: null,
    },
    teacherId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    classIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Class',
      },
    ],
    readBy: {
      type: [progressEntrySchema],
      default: [],
    },
    completedBy: {
      type: [progressEntrySchema],
      default: [],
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

materialSchema.index({ classIds: 1, grade: 1, subject: 1 });
materialSchema.index({ teacherId: 1, createdAt: -1 });

export const Material = mongoose.model('Material', materialSchema);

