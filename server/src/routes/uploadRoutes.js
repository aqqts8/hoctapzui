import path from 'node:path';
import fs from 'node:fs/promises';
import express from 'express';
import multer from 'multer';
import { authenticate, optionalAuthenticate, requireRole } from '../middleware/auth.js';
import { Submission } from '../models/Submission.js';
import { createRateLimiter } from '../middleware/rateLimit.js';
import { resolveLocalUploadPath, uploadFileBuffer } from '../services/cloudStorage.js';
import { AppError, asyncHandler } from '../utils/errors.js';

const router = express.Router();
const mediaUploadLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 60,
  message: 'Bạn tải tệp lên quá nhanh. Vui lòng thử lại sau ít phút.',
});

const MAX_MEDIA_SIZE_BYTES = 15 * 1024 * 1024;
const IMAGE_EXT_MIME = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};
const AUDIO_EXT_MIME = {
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
};
const INLINE_MEDIA_MIME = { ...IMAGE_EXT_MIME, ...AUDIO_EXT_MIME };

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_MEDIA_SIZE_BYTES,
    files: 1,
  },
});

function uploadMediaMiddleware(req, res, next) {
  upload.fields([
    { name: 'file', maxCount: 1 },
    { name: 'media', maxCount: 1 },
  ])(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
      return next(
        new AppError(400, 'Tệp tải lên vượt quá dung lượng tối đa 15MB.', 'FILE_TOO_LARGE')
      );
    }
    return next(new AppError(400, err.message || 'Không thể tiếp nhận tệp tải lên.', 'UPLOAD_ERROR'));
  });
}

function decodeOriginalFilename(rawName) {
  const name = String(rawName || 'media').trim();
  try {
    const decoded = Buffer.from(name, 'latin1').toString('utf8');
    if (decoded && !decoded.includes('\uFFFD')) return decoded;
  } catch {
    // Keep original
  }
  return name;
}

function isMimeCompatible(mediaType, ext, rawMime) {
  const mime = String(rawMime || '').toLowerCase().trim();
  if (!mime || mime === 'application/octet-stream') return true;
  if (mediaType === 'image') return mime.startsWith('image/');
  if (mediaType === 'audio') {
    return mime.startsWith('audio/') || (ext === '.m4a' && mime === 'video/mp4');
  }
  return false;
}

router.post(
  '/media',
  optionalAuthenticate,
  async (req, res, next) => {
    if (req.user && ['teacher', 'student', 'admin'].includes(req.user.role)) {
      return next();
    }
    if (req.guestAttempt) {
      const activeGuest = await Submission.exists({
        _id: req.guestAttempt.attemptId,
        examId: req.guestAttempt.examId,
        isGuest: true,
        status: 'in_progress',
      });
      if (activeGuest) {
        return next();
      }
    }
    return res.status(req.user ? 403 : 401).json({
      message: req.user
        ? 'Bạn không có quyền thực hiện thao tác này.'
        : 'Vui lòng đăng nhập để tiếp tục.',
      code: req.user ? 'FORBIDDEN' : 'UNAUTHORIZED',
    });
  },
  mediaUploadLimiter,
  uploadMediaMiddleware,
  asyncHandler(async (req, res) => {
    const file = req.files?.file?.[0] || req.files?.media?.[0] || req.file;
    if (!file) {
      throw new AppError(400, 'Vui lòng chọn tệp hình ảnh hoặc âm thanh để tải lên.', 'VALIDATION_ERROR');
    }

    const originalName = decodeOriginalFilename(file.originalname);
    const ext = path.extname(originalName).toLowerCase();

    let mediaType = null;
    if (Object.hasOwn(IMAGE_EXT_MIME, ext)) {
      mediaType = 'image';
    } else if (Object.hasOwn(AUDIO_EXT_MIME, ext)) {
      mediaType = 'audio';
    }

    if (!mediaType || !isMimeCompatible(mediaType, ext, file.mimetype)) {
      throw new AppError(
        400,
        'Chỉ hỗ trợ tệp hình ảnh (.png, .jpg, .jpeg, .webp, .gif) hoặc âm thanh (.mp3, .wav, .ogg, .m4a).',
        'UNSUPPORTED_FORMAT'
      );
    }

    const normalizedMime =
      file.mimetype && file.mimetype !== 'application/octet-stream'
        ? file.mimetype
        : INLINE_MEDIA_MIME[ext];

    const uploaded = await uploadFileBuffer({
      buffer: file.buffer,
      originalName: originalName.slice(0, 200),
      mimeType: normalizedMime,
      folder: 'media',
    });

    return res.status(201).json({
      media: {
        type: mediaType,
        url: uploaded.url,
        publicId: uploaded.publicId,
        resourceType: uploaded.resourceType,
        storage: uploaded.storage,
        fileName: uploaded.fileName,
        mimeType: uploaded.mimeType,
        size: uploaded.size,
      },
    });
  })
);

router.get(
  '/local/:folder/:filename',
  asyncHandler(async (req, res, next) => {
    const filePath = resolveLocalUploadPath(req.params.folder, req.params.filename);
    if (!filePath) {
      throw new AppError(400, 'Đường dẫn tệp không hợp lệ.', 'INVALID_PATH');
    }

    try {
      await fs.access(filePath);
    } catch {
      throw new AppError(404, 'Không tìm thấy tệp đã tải lên.', 'NOT_FOUND');
    }

    const ext = path.extname(filePath).toLowerCase();
    const inlineMime = INLINE_MEDIA_MIME[ext];

    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'"
    );
    res.setHeader('Cache-Control', 'public, max-age=86400');

    if (inlineMime) {
      res.setHeader('Content-Type', inlineMime);
    } else {
      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename*=UTF-8''${encodeURIComponent(path.basename(filePath))}`
      );
    }

    return res.sendFile(filePath, (err) => {
      if (err && !res.headersSent) {
        next(err);
      }
    });
  })
);

export default router;
