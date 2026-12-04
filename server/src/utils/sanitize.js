import mongoose from 'mongoose';

const OBJECT_ID_HEX_RE = /^[a-fA-F0-9]{24}$/;

export function isValidObjectId(value) {
  if (!value) return false;
  const str = String(value);
  return OBJECT_ID_HEX_RE.test(str) && mongoose.Types.ObjectId.isValid(str);
}

export function toPlainObject(value) {
  if (!value) return {};
  if (value instanceof Map) {
    return Object.fromEntries(value.entries());
  }
  if (typeof value === 'object') {
    return { ...value };
  }
  return {};
}

export function sanitizeUser(user) {
  if (!user) return null;
  const src = typeof user.toObject === 'function' ? user.toObject() : user;
  return {
    _id: src._id,
    fullName: src.fullName,
    email: src.email,
    role: src.role,
    authProvider: src.authProvider || 'local',
    phone: src.phone || '',
    className: src.className || '',
    school: src.school || '',
    createdAt: src.createdAt,
    updatedAt: src.updatedAt,
  };
}

export function escapeRegex(value) {
  return String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

