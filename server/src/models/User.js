import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: [true, 'Vui lòng nhập họ và tên.'],
      trim: true,
      minlength: [2, 'Họ và tên phải có ít nhất 2 ký tự.'],
      maxlength: [100, 'Họ và tên không được vượt quá 100 ký tự.'],
    },
    email: {
      type: String,
      required: [true, 'Vui lòng nhập email.'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Email không đúng định dạng.'],
    },
    passwordHash: {
      type: String,
      required: function () {
        return this.authProvider !== 'google';
      },
      default: null,
      select: false,
    },
    authProvider: {
      type: String,
      enum: ['local', 'google'],
      default: 'local',
    },
    googleId: {
      type: String,
      default: null,
      select: false,
    },
    role: {
      type: String,
      enum: {
        values: ['teacher', 'student', 'admin'],
        message: 'Vai trò phải là giáo viên, học sinh hoặc quản trị viên.',
      },
      required: [true, 'Vui lòng chọn vai trò.'],
    },
    phone: {
      type: String,
      trim: true,
      default: '',
      maxlength: [20, 'Số điện thoại không được vượt quá 20 ký tự.'],
    },
    className: {
      type: String,
      trim: true,
      default: '',
      maxlength: [80, 'Tên lớp không được vượt quá 80 ký tự.'],
    },
    school: {
      type: String,
      trim: true,
      default: '',
      maxlength: [150, 'Tên trường không được vượt quá 150 ký tự.'],
    },
    activeSessionId: {
      type: String,
      default: null,
      select: false,
    },
    isBlocked: {
      type: Boolean,
      default: false,
    },
    resetPasswordTokenHash: {
      type: String,
      default: null,
      select: false,
    },
    resetPasswordExpiresAt: {
      type: Date,
      default: null,
      select: false,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.passwordHash;
        delete ret.googleId;
        delete ret.activeSessionId;
        delete ret.resetPasswordTokenHash;
        delete ret.resetPasswordExpiresAt;
        delete ret.__v;
        return ret;
      },
    },
    toObject: {
      transform(_doc, ret) {
        delete ret.passwordHash;
        delete ret.googleId;
        delete ret.activeSessionId;
        delete ret.resetPasswordTokenHash;
        delete ret.resetPasswordExpiresAt;
        delete ret.__v;
        return ret;
      },
    },
  }
);

userSchema.index(
  { googleId: 1 },
  { unique: true, partialFilterExpression: { googleId: { $type: 'string' } } }
);

export const User = mongoose.model('User', userSchema);

