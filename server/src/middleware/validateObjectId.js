import { isValidObjectId } from '../utils/sanitize.js';

export function validateObjectId(...paramNames) {
  const names = paramNames.length > 0 ? paramNames : ['id'];
  return (req, res, next) => {
    for (const name of names) {
      const value = req.params[name];
      if (value !== undefined && !isValidObjectId(value)) {
        return res.status(400).json({
          message: 'Mã định danh không hợp lệ.',
          code: 'INVALID_ID',
        });
      }
    }
    return next();
  };
}

