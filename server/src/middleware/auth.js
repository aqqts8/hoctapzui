import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';

let devFallbackJwtSecret = null;

export function getJwtSecret() {
  const configured = process.env.JWT_SECRET?.trim();
  if (configured) return configured;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET chưa được cấu hình.');
  }
  if (!devFallbackJwtSecret) {
    devFallbackJwtSecret = crypto.randomBytes(32).toString('hex');
    console.warn('[Auth] JWT_SECRET chưa được đặt — dùng khóa tạm thời cho phiên local dev.');
  }
  return devFallbackJwtSecret;
}

export function signAuthToken(user, sessionId = null) {
  const secret = getJwtSecret();
  const payload = {
    userId: String(user._id),
    role: user.role,
    ...(sessionId ? { sessionId } : {}),
  };
  return jwt.sign(payload, secret, { algorithm: 'HS256', expiresIn: '7d' });
}

export function signGoogleOnboardingToken({ sub, email }) {
  const secret = getJwtSecret();
  return jwt.sign(
    {
      type: 'google_onboarding',
      sub: String(sub),
      email: String(email).trim().toLowerCase(),
    },
    secret,
    { algorithm: 'HS256', expiresIn: '30m' }
  );
}

export function verifyGoogleOnboardingToken(token) {
  if (!token) return null;
  try {
    const decoded = jwt.verify(String(token), getJwtSecret(), { algorithms: ['HS256'] });
    if (decoded?.type !== 'google_onboarding' || !decoded.sub || !decoded.email) {
      return null;
    }
    return {
      sub: String(decoded.sub),
      email: String(decoded.email).trim().toLowerCase(),
    };
  } catch {
    return null;
  }
}

export function signGuestAttemptToken(attempt) {
  const secret = getJwtSecret();
  return jwt.sign(
    {
      type: 'guest_attempt',
      attemptId: String(attempt._id),
      examId: String(attempt.examId),
    },
    secret,
    { algorithm: 'HS256', expiresIn: '24h' }
  );
}

export function extractGuestAttemptToken(req) {
  const headerToken = req.headers['x-guest-token'];
  if (typeof headerToken === 'string' && headerToken.trim()) {
    return headerToken.trim();
  }
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Guest ')) {
    return authHeader.slice(6).trim();
  }
  if (typeof req.query?.guestToken === 'string' && req.query.guestToken.trim()) {
    return req.query.guestToken.trim();
  }
  if (typeof req.body?.guestToken === 'string' && req.body.guestToken.trim()) {
    return req.body.guestToken.trim();
  }
  return '';
}

export function verifyGuestAttemptToken(token) {
  if (!token) return null;
  try {
    const decoded = jwt.verify(token, getJwtSecret(), { algorithms: ['HS256'] });
    if (decoded?.type !== 'guest_attempt' || !decoded.attemptId || !decoded.examId) {
      return null;
    }
    return {
      attemptId: String(decoded.attemptId),
      examId: String(decoded.examId),
    };
  } catch {
    return null;
  }
}

export function isAttemptExamineeOwner(req, attempt, exam = null) {
  if (!attempt) return false;
  if (req.user?.role === 'student' && attempt.studentId && attempt.studentId.equals(req.user._id)) {
    return true;
  }
  const examIdStr = String(exam?._id || attempt.examId);
  if (
    attempt.isGuest &&
    req.guestAttempt &&
    req.guestAttempt.attemptId === String(attempt._id) &&
    req.guestAttempt.examId === examIdStr
  ) {
    return true;
  }
  return false;
}

async function resolveBearerUser(req, { strict }) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return {
      user: null,
      error: strict
        ? { status: 401, message: 'Vui lòng đăng nhập để tiếp tục.', code: 'UNAUTHORIZED' }
        : null,
    };
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return {
      user: null,
      error: strict
        ? { status: 401, message: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.', code: 'UNAUTHORIZED' }
        : null,
    };
  }

  const secret = getJwtSecret();

  let decoded;
  try {
    decoded = jwt.verify(token, secret, { algorithms: ['HS256'] });
  } catch {
    return {
      user: null,
      error: strict
        ? { status: 401, message: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.', code: 'UNAUTHORIZED' }
        : null,
    };
  }

  const user = await User.findById(decoded.userId).select('+activeSessionId');
  if (!user) {
    return {
      user: null,
      error: strict
        ? { status: 401, message: 'Tài khoản không tồn tại hoặc phiên đăng nhập đã hết hạn.', code: 'UNAUTHORIZED' }
        : null,
    };
  }

  if (user.isBlocked) {
    return {
      user: null,
      error: {
        status: 403,
        message: 'Tài khoản của bạn đã bị khóa bởi quản trị viên.',
        code: 'ACCOUNT_BLOCKED',
      },
    };
  }

  if ((decoded.sessionId || user.activeSessionId) && decoded.sessionId !== user.activeSessionId) {
    return {
      user: null,
      error: strict
        ? {
            status: 401,
            message: 'Tài khoản đã được đăng nhập trên thiết bị khác. Vui lòng đăng nhập lại.',
            code: 'SESSION_REPLACED',
          }
        : null,
    };
  }

  return { user, error: null };
}

export async function authenticate(req, res, next) {
  try {
    const { user, error } = await resolveBearerUser(req, { strict: true });
    if (error) {
      return res.status(error.status).json({
        message: error.message,
        code: error.code,
      });
    }
    req.user = user;
    return next();
  } catch (err) {
    return next(err);
  }
}

export async function optionalAuthenticate(req, res, next) {
  try {
    const { user, error } = await resolveBearerUser(req, { strict: false });
    if (error) {
      return res.status(error.status).json({
        message: error.message,
        code: error.code,
      });
    }
    req.user = user || null;
    req.guestAttempt = verifyGuestAttemptToken(extractGuestAttemptToken(req));
    return next();
  } catch (err) {
    return next(err);
  }
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        message: 'Vui lòng đăng nhập để tiếp tục.',
        code: 'UNAUTHORIZED',
      });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        message: 'Bạn không có quyền thực hiện thao tác này.',
        code: 'FORBIDDEN',
      });
    }
    return next();
  };
}
