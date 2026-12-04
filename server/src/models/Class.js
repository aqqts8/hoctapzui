import crypto from 'node:crypto';
import mongoose from 'mongoose';

const JOIN_CODE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

const classSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Vui lòng nhập tên lớp học.'],
      trim: true,
      maxlength: [150, 'Tên lớp học không được vượt quá 150 ký tự.'],
    },
    grade: {
      type: String,
      trim: true,
      default: 'Lớp 12',
      maxlength: [50, 'Khối lớp không được vượt quá 50 ký tự.'],
    },
    subject: {
      type: String,
      trim: true,
      default: '',
      maxlength: [100, 'Tên môn học không được vượt quá 100 ký tự.'],
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: [1000, 'Mô tả không được vượt quá 1000 ký tự.'],
    },
    joinCode: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      match: [/^[A-Z0-9]{6}$/, 'Mã tham gia lớp phải gồm 6 ký tự chữ in hoa hoặc số.'],
    },
    teacherId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    coTeacherIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    students: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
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

classSchema.index({ students: 1 });
classSchema.index({ coTeacherIds: 1 });

classSchema.statics.generateUniqueJoinCode = async function generateUniqueJoinCode() {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    let code = '';
    for (let i = 0; i < 6; i += 1) {
      code += JOIN_CODE_CHARS[crypto.randomInt(0, JOIN_CODE_CHARS.length)];
    }
    const exists = await this.exists({ joinCode: code });
    if (!exists) return code;
  }
  throw new Error('Không thể tạo mã tham gia lớp duy nhất.');
};

export const Class = mongoose.model('Class', classSchema);

