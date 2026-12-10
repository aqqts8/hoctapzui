import crypto from 'node:crypto';
import express from 'express';
import bcrypt from 'bcryptjs';
import { User } from '../models/User.js';
import {
  authenticate,
  signAuthToken,
  signGoogleOnboardingToken,
  verifyGoogleOnboardingToken,
} from '../middleware/auth.js';
import { createRateLimiter } from '../middleware/rateLimit.js';
import {
  claimEmailRelayPayload,
  isSmtpConfigured,
  sendEmail,
} from '../services/emailService.js';
import {
  getGoogleClientId,
  verifyGoogleAccessToken,
  verifyGoogleIdToken,
} from '../services/googleAuthService.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { sanitizeUser } from '../utils/sanitize.js';

const EMAIL_RE = /^\S+@\S+\.\S+$/;
const authLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 60 });
const RESET_TTL_MS = 15 * 60 * 1000;

function formatAuthUser(user, hasPassword) {
  return {
    ...sanitizeUser(user),
    hasPassword: Boolean(hasPassword),
  };
}

function getClientBaseUrl(req) {
  const configured = (process.env.CLIENT_URL || 'http://localhost:5173')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  const reqOrigin = String(req?.headers?.origin || '').trim().replace(/\/+$/, '');
  if (reqOrigin && configured.includes(reqOrigin)) {
    return reqOrigin;
  }

  const httpsOrigin = configured.find((origin) => origin.startsWith('https://'));
  return httpsOrigin || configured[0] || 'http://localhost:5173';
}

function getBcryptRounds() {
  const configured = Number(process.env.BCRYPT_ROUNDS);
  return Number.isInteger(configured) && configured >= 4 && configured <= 14 ? configured : 12;
}

export function createAuthRouter({
  verifyGoogleCredential = verifyGoogleIdToken,
  verifyGoogleAccess = verifyGoogleAccessToken,
} = {}) {
  const router = express.Router();

  router.post(
    '/register',
    authLimiter,
    asyncHandler(async (req, res) => {
      const fullName = String(req.body?.fullName || '').trim();
      const email = String(req.body?.email || '').trim().toLowerCase();
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const role = req.body?.role;
      const phone = String(req.body?.phone || '').trim();
      const className = String(req.body?.className || '').trim().slice(0, 80);
      const school = String(req.body?.school || '').trim();

      if (fullName.length < 2) {
        throw new AppError(400, 'Họ và tên phải có ít nhất 2 ký tự.', 'VALIDATION_ERROR');
      }
      if (!EMAIL_RE.test(email)) {
        throw new AppError(400, 'Email không đúng định dạng.', 'VALIDATION_ERROR');
      }
      if (password.length < 6 || password.length > 128) {
        throw new AppError(400, 'Mật khẩu phải từ 6 đến 128 ký tự.', 'VALIDATION_ERROR');
      }
      if (!['teacher', 'student'].includes(role)) {
        throw new AppError(400, 'Vai trò không hợp lệ (chỉ chấp nhận giáo viên hoặc học sinh).', 'VALIDATION_ERROR');
      }

      const existing = await User.exists({ email });
      if (existing) {
        throw new AppError(409, 'Email này đã được sử dụng.', 'EMAIL_EXISTS');
      }

      const passwordHash = await bcrypt.hash(password, getBcryptRounds());
      const sessionId = crypto.randomUUID();
      const user = await User.create({
        fullName,
        email,
        passwordHash,
        authProvider: 'local',
        role,
        phone,
        className,
        school,
        activeSessionId: sessionId,
      });

      const token = signAuthToken(user, sessionId);
      return res.status(201).json({
        token,
        user: formatAuthUser(user, true),
      });
    })
  );

  router.post(
    '/login',
    authLimiter,
    asyncHandler(async (req, res) => {
      const email = String(req.body?.email || '').trim().toLowerCase();
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (!email || !password) {
        throw new AppError(400, 'Vui lòng nhập đầy đủ email và mật khẩu.', 'VALIDATION_ERROR');
      }

      const user = await User.findOne({ email }).select('+passwordHash');
      if (!user) {
        throw new AppError(401, 'Email hoặc mật khẩu không đúng.', 'INVALID_CREDENTIALS');
      }

      if (!user.passwordHash) {
        throw new AppError(
          400,
          'Tài khoản này đăng nhập bằng Google và chưa đặt mật khẩu. Vui lòng nhấn "Tiếp tục với Google" hoặc dùng Quên mật khẩu.',
          'GOOGLE_ACCOUNT_NO_PASSWORD'
        );
      }

      const isMatch = await bcrypt.compare(password, user.passwordHash);
      if (!isMatch) {
        throw new AppError(401, 'Email hoặc mật khẩu không đúng.', 'INVALID_CREDENTIALS');
      }

      if (user.isBlocked) {
        throw new AppError(
          403,
          'Tài khoản của bạn đã bị khóa bởi quản trị viên.',
          'ACCOUNT_BLOCKED'
        );
      }

      const sessionId = crypto.randomUUID();
      user.activeSessionId = sessionId;
      await user.save();

      const token = signAuthToken(user, sessionId);
      return res.status(200).json({
        token,
        user: formatAuthUser(user, true),
      });
    })
  );

  router.get('/google/config', (_req, res) => {
    const clientId = getGoogleClientId();
    return res.status(200).json({
      enabled: Boolean(clientId),
      clientId,
    });
  });

  router.post(
    '/google',
    authLimiter,
    asyncHandler(async (req, res) => {
      const credential = typeof req.body?.credential === 'string' ? req.body.credential.trim() : '';
      const accessToken =
        typeof req.body?.accessToken === 'string' ? req.body.accessToken.trim() : '';

      if (!credential && !accessToken) {
        throw new AppError(400, 'Thiếu mã xác thực Google.', 'VALIDATION_ERROR');
      }

      const { sub, email } = credential
        ? await verifyGoogleCredential(credential)
        : await verifyGoogleAccess(accessToken);
      const user = await User.findOne({
        $or: [{ googleId: sub }, { email }],
      }).select('+googleId +passwordHash');

      if (user) {
        if (user.isBlocked) {
          throw new AppError(
            403,
            'Tài khoản của bạn đã bị khóa bởi quản trị viên.',
            'ACCOUNT_BLOCKED'
          );
        }

        const sessionId = crypto.randomUUID();
        if (!user.googleId) {
          user.googleId = sub;
        }
        user.activeSessionId = sessionId;
        await user.save();

        const token = signAuthToken(user, sessionId);
        return res.status(200).json({
          requiresProfileCompletion: false,
          token,
          user: formatAuthUser(user, Boolean(user.passwordHash)),
        });
      }

      // First-time Google user: NEVER auto-save Google display name.
      // Issue short-lived onboarding token so user must input Họ tên, Lớp, Trường học.
      const onboardingToken = signGoogleOnboardingToken({ sub, email });
      return res.status(200).json({
        requiresProfileCompletion: true,
        onboardingToken,
        email,
      });
    })
  );

  router.post(
    '/google/complete',
    authLimiter,
    asyncHandler(async (req, res) => {
      const onboardingToken =
        typeof req.body?.onboardingToken === 'string' ? req.body.onboardingToken.trim() : '';
      const identity = verifyGoogleOnboardingToken(onboardingToken);
      if (!identity) {
        throw new AppError(
          401,
          'Phiên hoàn tất đăng nhập Google không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập Google lại.',
          'INVALID_ONBOARDING_TOKEN'
        );
      }

      const role = req.body?.role || 'student';
      const fullName = String(req.body?.fullName || '').trim().slice(0, 100);
      const className = String(req.body?.className || '').trim().slice(0, 80);
      const school = String(req.body?.school || '').trim().slice(0, 150);
      const phone = String(req.body?.phone || '').trim().slice(0, 20);

      if (!['teacher', 'student'].includes(role)) {
        throw new AppError(
          400,
          'Vai trò không hợp lệ (chỉ chấp nhận giáo viên hoặc học sinh).',
          'VALIDATION_ERROR'
        );
      }
      if (fullName.length < 2) {
        throw new AppError(400, 'Vui lòng nhập họ và tên (tối thiểu 2 ký tự).', 'VALIDATION_ERROR');
      }
      if (role === 'student' && className.length < 1) {
        throw new AppError(400, 'Vui lòng nhập tên lớp học.', 'VALIDATION_ERROR');
      }
      if (school.length < 2) {
        throw new AppError(
          400,
          'Vui lòng nhập tên trường học (tối thiểu 2 ký tự).',
          'VALIDATION_ERROR'
        );
      }

      const existing = await User.findOne({
        $or: [{ googleId: identity.sub }, { email: identity.email }],
      });
      if (existing) {
        throw new AppError(
          409,
          'Tài khoản với email Google này đã tồn tại. Vui lòng đăng nhập lại.',
          'EMAIL_EXISTS'
        );
      }

      const sessionId = crypto.randomUUID();
      const user = await User.create({
        fullName,
        email: identity.email,
        googleId: identity.sub,
        authProvider: 'google',
        passwordHash: null,
        role,
        className,
        school,
        phone,
        activeSessionId: sessionId,
      });

      const token = signAuthToken(user, sessionId);
      return res.status(201).json({
        token,
        user: formatAuthUser(user, false),
        message: 'Hoàn tất đăng ký tài khoản Google thành công.',
      });
    })
  );

  router.post(
    '/logout',
    authenticate,
    asyncHandler(async (req, res) => {
      await User.findByIdAndUpdate(req.user._id, { $set: { activeSessionId: null } });
      return res.status(200).json({ message: 'Đã đăng xuất thành công.' });
    })
  );

  router.get(
    '/me',
    authenticate,
    asyncHandler(async (req, res) => {
      const hasPassword = Boolean(
        await User.exists({ _id: req.user._id, passwordHash: { $type: 'string' } })
      );
      return res.status(200).json({
        user: formatAuthUser(req.user, hasPassword),
      });
    })
  );

  router.put(
    '/profile',
    authenticate,
    asyncHandler(async (req, res) => {
      const fullName = String(req.body?.fullName || '').trim();
      const phone = req.body?.phone !== undefined ? String(req.body.phone).trim() : req.user.phone;
      const className =
        req.body?.className !== undefined
          ? String(req.body.className).trim().slice(0, 80)
          : req.user.className || '';
      const school =
        req.body?.school !== undefined ? String(req.body.school).trim() : req.user.school;

      if (fullName.length < 2) {
        throw new AppError(400, 'Họ và tên phải có ít nhất 2 ký tự.', 'VALIDATION_ERROR');
      }

      const updated = await User.findByIdAndUpdate(
        req.user._id,
        { $set: { fullName, phone, className, school } },
        { new: true, runValidators: true }
      ).select('+passwordHash');

      return res.status(200).json({
        user: formatAuthUser(updated, Boolean(updated.passwordHash)),
        message: 'Cập nhật thông tin cá nhân thành công.',
      });
    })
  );

  router.put(
    '/password',
    authenticate,
    authLimiter,
    asyncHandler(async (req, res) => {
      const currentPassword =
        typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
      const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

      if (!newPassword) {
        throw new AppError(400, 'Vui lòng nhập mật khẩu mới.', 'VALIDATION_ERROR');
      }
      if (newPassword.length < 6 || newPassword.length > 128) {
        throw new AppError(400, 'Mật khẩu mới phải từ 6 đến 128 ký tự.', 'VALIDATION_ERROR');
      }

      const user = await User.findById(req.user._id).select('+passwordHash');
      if (user.passwordHash) {
        if (!currentPassword) {
          throw new AppError(400, 'Vui lòng nhập mật khẩu hiện tại và mật khẩu mới.', 'VALIDATION_ERROR');
        }
        const isMatch = await bcrypt.compare(currentPassword, user.passwordHash);
        if (!isMatch) {
          throw new AppError(400, 'Mật khẩu hiện tại không đúng.', 'INVALID_PASSWORD');
        }
      }

      user.passwordHash = await bcrypt.hash(newPassword, getBcryptRounds());
      await user.save();

      return res.status(200).json({
        message: 'Cập nhật mật khẩu thành công.',
        hasPassword: true,
      });
    })
  );

  router.post(
    '/internal/email-relay/claim',
    authLimiter,
    asyncHandler(async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const payload = claimEmailRelayPayload(req.body?.relayId);
      if (!payload) {
        throw new AppError(
          404,
          'Relay token không hợp lệ hoặc đã hết hạn.',
          'INVALID_RELAY_TOKEN'
        );
      }
      return res.status(200).json({ ok: true, ...payload });
    })
  );

  router.post(
    '/forgot-password',
    authLimiter,
    asyncHandler(async (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!EMAIL_RE.test(email)) {
      throw new AppError(400, 'Vui lòng nhập email hợp lệ.', 'VALIDATION_ERROR');
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(200).json({
        message: 'Nếu email tồn tại trong hệ thống, hướng dẫn đặt lại mật khẩu đã được gửi.',
      });
    }

    if (user.isBlocked) {
      throw new AppError(
        403,
        'Tài khoản của bạn đã bị khóa bởi quản trị viên.',
        'ACCOUNT_BLOCKED'
      );
    }

    const resetToken = crypto.randomBytes(3).toString('hex');
    const resetTokenHash = crypto.createHash('sha256').update(resetToken).digest('hex');

    user.resetPasswordTokenHash = resetTokenHash;
    user.resetPasswordExpiresAt = new Date(Date.now() + RESET_TTL_MS);
    await user.save();

    const resetUrl = `${getClientBaseUrl(req)}/reset-password?token=${encodeURIComponent(resetToken)}`;
    const html = `
      <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #0F172A;">
        <h2>Đặt lại mật khẩu</h2>
        <p>Xin chào <strong>${user.fullName}</strong>,</p>
        <p>Bạn đã yêu cầu đặt lại mật khẩu cho tài khoản tại hoctapzui.</p>
        <p>Mã xác nhận đặt lại mật khẩu của bạn là: <strong style="font-size: 18px; letter-spacing: 2px;">${resetToken}</strong></p>
        <p>Hoặc nhấn trực tiếp vào liên kết bên dưới (có hiệu lực trong 15 phút):</p>
        <p><a href="${resetUrl}" style="color: #2563EB;">${resetUrl}</a></p>
        <p>Nếu bạn không thực hiện yêu cầu này, vui lòng bỏ qua email.</p>
      </div>
    `;
    const text = `Xin chào ${user.fullName}, mã đặt lại mật khẩu của bạn là: ${resetToken}. Hoặc truy cập: ${resetUrl} (hiệu lực 15 phút).`;

    try {
      await sendEmail({
        to: user.email,
        subject: 'Đặt lại mật khẩu - hoctapzui',
        html,
        text,
      });
    } catch (mailErr) {
      console.error('Lỗi gửi email quên mật khẩu:', mailErr?.message || mailErr);
      user.resetPasswordTokenHash = null;
      user.resetPasswordExpiresAt = null;
      await user.save();
      throw new AppError(
        502,
        'Không thể gửi email đặt lại mật khẩu lúc này. Vui lòng thử lại sau hoặc đăng nhập với tài khoản google.',
        'EMAIL_SEND_FAILED'
      );
    }

    const smtpReady = isSmtpConfigured();
    const responseBody = {
      message: smtpReady
        ? 'Đã gửi email hướng dẫn đặt lại mật khẩu. Vui lòng kiểm tra hộp thư của bạn.'
        : 'Chế độ dev (chưa cấu hình SMTP): vui lòng sử dụng mã hoặc liên kết đặt lại mật khẩu bên dưới.',
    };

    if (!smtpReady && process.env.NODE_ENV !== 'production') {
      responseBody.devResetToken = resetToken;
      responseBody.devResetUrl = resetUrl;
    }

    return res.status(200).json(responseBody);
  })
);

router.post(
  '/reset-password',
  authLimiter,
  asyncHandler(async (req, res) => {
    const token = String(req.body?.token || '').trim();
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (!token) {
      throw new AppError(400, 'Vui lòng nhập mã đặt lại mật khẩu.', 'VALIDATION_ERROR');
    }
    if (newPassword.length < 6 || newPassword.length > 128) {
      throw new AppError(400, 'Mật khẩu mới phải từ 6 đến 128 ký tự.', 'VALIDATION_ERROR');
    }

    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const user = await User.findOne({
      resetPasswordTokenHash: tokenHash,
      resetPasswordExpiresAt: { $gt: new Date() },
    }).select('+resetPasswordTokenHash +resetPasswordExpiresAt');

    if (!user) {
      throw new AppError(
        400,
        'Mã đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.',
        'INVALID_RESET_TOKEN'
      );
    }

    if (user.isBlocked) {
      throw new AppError(
        403,
        'Tài khoản của bạn đã bị khóa bởi quản trị viên.',
        'ACCOUNT_BLOCKED'
      );
    }

    user.passwordHash = await bcrypt.hash(newPassword, getBcryptRounds());
    user.resetPasswordTokenHash = null;
    user.resetPasswordExpiresAt = null;
    user.activeSessionId = null;
    await user.save();

      return res.status(200).json({
        message: 'Đặt lại mật khẩu thành công. Bạn có thể đăng nhập bằng mật khẩu mới.',
      });
    })
  );

  return router;
}

export default createAuthRouter();

