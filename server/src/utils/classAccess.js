import { Class } from '../models/Class.js';
import { AppError } from './errors.js';
import { isValidObjectId } from './sanitize.js';

export async function resolveTeacherClassIds(rawClassIds, teacherId) {
  if (rawClassIds === undefined) return [];
  if (!Array.isArray(rawClassIds)) {
    throw new AppError(400, 'Danh sách lớp áp dụng không hợp lệ.', 'VALIDATION_ERROR');
  }
  const uniqueIds = [...new Set(rawClassIds.map(String).filter(Boolean))];
  for (const id of uniqueIds) {
    if (!isValidObjectId(id)) {
      throw new AppError(400, 'Mã định danh lớp học không hợp lệ.', 'INVALID_ID');
    }
  }
  if (uniqueIds.length === 0) return [];

  const accessibleClasses = await Class.find({
    _id: { $in: uniqueIds },
    $or: [{ teacherId }, { coTeacherIds: teacherId }],
  })
    .select('_id')
    .lean();

  if (accessibleClasses.length !== uniqueIds.length) {
    throw new AppError(403, 'Một hoặc nhiều lớp học không thuộc quyền quản lý của bạn.', 'FORBIDDEN');
  }
  return accessibleClasses.map((c) => c._id);
}

