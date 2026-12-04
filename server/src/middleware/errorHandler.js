import { AppError } from '../utils/errors.js';

export function notFoundHandler(_req, res) {
  return res.status(404).json({
    message: 'Không tìm thấy đường dẫn API.',
    code: 'NOT_FOUND',
  });
}

export function errorHandler(err, _req, res, _next) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      message: err.message,
      code: err.code,
      ...err.extra,
    });
  }

  if (err?.type === 'entity.parse.failed' || err instanceof SyntaxError) {
    return res.status(400).json({
      message: 'Dữ liệu JSON gửi lên không hợp lệ.',
      code: 'INVALID_JSON',
    });
  }

  if (err?.name === 'CastError') {
    return res.status(400).json({
      message: 'Mã định danh không hợp lệ.',
      code: 'INVALID_ID',
    });
  }

  if (err?.name === 'ValidationError') {
    const firstMsg = Object.values(err.errors || {})[0]?.message;
    return res.status(400).json({
      message: firstMsg || 'Dữ liệu đầu vào không hợp lệ.',
      code: 'VALIDATION_ERROR',
    });
  }

  if (err?.code === 11000) {
    return res.status(409).json({
      message: 'Dữ liệu đã tồn tại trong hệ thống.',
      code: 'DUPLICATE_KEY',
    });
  }

  if (err?.message === 'Origin not allowed by CORS') {
    return res.status(403).json({
      message: 'Nguồn truy cập không được phép bởi chính sách CORS.',
      code: 'CORS_FORBIDDEN',
    });
  }

  console.error('[Server Error]', err?.message || err);
  return res.status(500).json({
    message: 'Đã xảy ra lỗi hệ thống. Vui lòng thử lại sau.',
    code: 'INTERNAL_ERROR',
  });
}

