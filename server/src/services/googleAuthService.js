import crypto from 'node:crypto';
import { AppError } from '../utils/errors.js';

const GOOGLE_CERTS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const DEFAULT_CACHE_TTL_MS = 5 * 60 * 1000;

let jwksCache = {
  keys: [],
  expiresAt: 0,
};

export function getGoogleClientId() {
  return String(process.env.GOOGLE_CLIENT_ID || '').trim();
}

export function clearGoogleCertsCache() {
  jwksCache = { keys: [], expiresAt: 0 };
}

function decodeBase64UrlJson(segment) {
  try {
    const jsonStr = Buffer.from(segment, 'base64url').toString('utf8');
    const parsed = JSON.parse(jsonStr);
    if (!parsed || typeof parsed !== 'object') {
      throw new Error('Invalid JSON object');
    }
    return parsed;
  } catch {
    throw new AppError(401, 'Mã xác thực Google không hợp lệ.', 'INVALID_GOOGLE_TOKEN');
  }
}

function parseCacheMaxAgeMs(cacheControlHeader) {
  const match = String(cacheControlHeader || '').match(/max-age=(\d+)/i);
  if (!match) return DEFAULT_CACHE_TTL_MS;
  const seconds = Number.parseInt(match[1], 10);
  if (!Number.isFinite(seconds) || seconds <= 0) return DEFAULT_CACHE_TTL_MS;
  return Math.min(seconds * 1000, 60 * 60 * 1000);
}

async function fetchGoogleJwks(fetchImpl, forceRefresh = false) {
  const useSharedCache = fetchImpl === globalThis.fetch;
  const now = Date.now();
  if (useSharedCache && !forceRefresh && jwksCache.keys.length > 0 && now < jwksCache.expiresAt) {
    return jwksCache.keys;
  }

  let res;
  try {
    res = await fetchImpl(GOOGLE_CERTS_URL);
  } catch {
    throw new AppError(
      502,
      'Không thể kết nối máy chủ xác thực Google. Vui lòng thử lại.',
      'GOOGLE_CERTS_UNAVAILABLE'
    );
  }

  if (!res?.ok) {
    throw new AppError(
      502,
      'Không thể tải khóa xác thực Google. Vui lòng thử lại.',
      'GOOGLE_CERTS_UNAVAILABLE'
    );
  }

  const data = await res.json().catch(() => null);
  const keys = Array.isArray(data?.keys) ? data.keys : [];
  if (keys.length === 0) {
    throw new AppError(502, 'Danh sách khóa xác thực Google không hợp lệ.', 'GOOGLE_CERTS_UNAVAILABLE');
  }

  if (useSharedCache) {
    jwksCache = {
      keys,
      expiresAt: now + parseCacheMaxAgeMs(res.headers?.get?.('cache-control')),
    };
  }
  return keys;
}

export async function verifyGoogleIdToken(
  credential,
  {
    expectedClientId = getGoogleClientId(),
    fetchImpl = globalThis.fetch,
    nowSeconds = Math.floor(Date.now() / 1000),
  } = {}
) {
  const configuredAudiences = String(expectedClientId || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (configuredAudiences.length === 0) {
    throw new AppError(
      503,
      'Đăng nhập bằng Google chưa được cấu hình trên máy chủ (thiếu GOOGLE_CLIENT_ID).',
      'GOOGLE_AUTH_UNCONFIGURED'
    );
  }

  if (typeof credential !== 'string' || !credential.trim()) {
    throw new AppError(400, 'Thiếu mã xác thực Google.', 'VALIDATION_ERROR');
  }

  const parts = credential.trim().split('.');
  if (parts.length !== 3 || parts.some((p) => !p)) {
    throw new AppError(401, 'Mã xác thực Google không đúng định dạng.', 'INVALID_GOOGLE_TOKEN');
  }

  const header = decodeBase64UrlJson(parts[0]);
  const payload = decodeBase64UrlJson(parts[1]);

  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    throw new AppError(401, 'Thuật toán hoặc khóa chữ ký Google không hợp lệ.', 'INVALID_GOOGLE_TOKEN');
  }

  if (payload.iss !== 'accounts.google.com' && payload.iss !== 'https://accounts.google.com') {
    throw new AppError(401, 'Nguồn cấp mã xác thực Google không hợp lệ.', 'INVALID_GOOGLE_TOKEN');
  }

  if (!configuredAudiences.includes(String(payload.aud || ''))) {
    throw new AppError(401, 'Mã xác thực Google không thuộc ứng dụng này.', 'INVALID_GOOGLE_TOKEN');
  }

  if (typeof payload.exp !== 'number' || payload.exp <= nowSeconds) {
    throw new AppError(401, 'Phiên xác thực Google đã hết hạn. Vui lòng thử lại.', 'INVALID_GOOGLE_TOKEN');
  }

  if (typeof payload.nbf === 'number' && payload.nbf > nowSeconds + 60) {
    throw new AppError(401, 'Mã xác thực Google chưa có hiệu lực.', 'INVALID_GOOGLE_TOKEN');
  }

  if (typeof payload.sub !== 'string' || !payload.sub.trim()) {
    throw new AppError(401, 'Tài khoản Google thiếu mã định danh.', 'INVALID_GOOGLE_TOKEN');
  }

  const email = String(payload.email || '').trim().toLowerCase();
  if (!email || payload.email_verified !== true) {
    throw new AppError(
      401,
      'Tài khoản Google chưa xác minh email hoặc không cung cấp email.',
      'GOOGLE_EMAIL_UNVERIFIED'
    );
  }

  let keys = await fetchGoogleJwks(fetchImpl, false);
  let jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) {
    keys = await fetchGoogleJwks(fetchImpl, true);
    jwk = keys.find((k) => k.kid === header.kid);
  }
  if (!jwk) {
    throw new AppError(401, 'Không tìm thấy khóa công khai phù hợp từ Google.', 'INVALID_GOOGLE_TOKEN');
  }

  let isValidSig = false;
  try {
    const publicKey = crypto.createPublicKey({ key: jwk, format: 'jwk' });
    const signedInput = Buffer.from(`${parts[0]}.${parts[1]}`, 'utf8');
    const signature = Buffer.from(parts[2], 'base64url');
    isValidSig = crypto.verify('RSA-SHA256', signedInput, publicKey, signature);
  } catch {
    isValidSig = false;
  }

  if (!isValidSig) {
    throw new AppError(401, 'Chữ ký xác thực Google không hợp lệ.', 'INVALID_GOOGLE_TOKEN');
  }

  // Explicitly discard Google display name so users must enter their own fullName
  return {
    sub: payload.sub.trim(),
    email,
  };
}

export async function verifyGoogleAccessToken(
  accessToken,
  {
    expectedClientId = getGoogleClientId(),
    fetchImpl = globalThis.fetch,
  } = {}
) {
  const configuredAudiences = String(expectedClientId || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (configuredAudiences.length === 0) {
    throw new AppError(
      503,
      'Đăng nhập bằng Google chưa được cấu hình trên máy chủ (thiếu GOOGLE_CLIENT_ID).',
      'GOOGLE_AUTH_UNCONFIGURED'
    );
  }

  if (typeof accessToken !== 'string' || !accessToken.trim()) {
    throw new AppError(400, 'Thiếu access token xác thực Google.', 'VALIDATION_ERROR');
  }

  let tokenInfoRes;
  try {
    tokenInfoRes = await fetchImpl(
      `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(accessToken.trim())}`
    );
  } catch {
    throw new AppError(
      502,
      'Không thể kết nối máy chủ xác thực Google. Vui lòng thử lại.',
      'GOOGLE_TOKENINFO_UNAVAILABLE'
    );
  }

  const info = await tokenInfoRes.json().catch(() => null);
  if (!tokenInfoRes.ok || !info || typeof info !== 'object') {
    throw new AppError(401, 'Phiên xác thực Google không hợp lệ hoặc đã hết hạn.', 'INVALID_GOOGLE_TOKEN');
  }

  const tokenAudience = String(info.aud || info.azp || '').trim();
  if (!configuredAudiences.includes(tokenAudience)) {
    throw new AppError(401, 'Mã xác thực Google không thuộc ứng dụng này.', 'INVALID_GOOGLE_TOKEN');
  }

  if (info.expires_in !== undefined && Number(info.expires_in) <= 0) {
    throw new AppError(401, 'Phiên xác thực Google đã hết hạn. Vui lòng thử lại.', 'INVALID_GOOGLE_TOKEN');
  }

  let sub = String(info.sub || '').trim();
  let email = String(info.email || '').trim().toLowerCase();
  let emailVerified = info.email_verified === true || info.email_verified === 'true';

  if (!sub || !email) {
    const userInfoRes = await fetchImpl('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${accessToken.trim()}` },
    }).catch(() => null);
    const userInfo = await userInfoRes?.json?.().catch(() => null);
    if (userInfoRes?.ok && userInfo) {
      sub = sub || String(userInfo.sub || '').trim();
      email = email || String(userInfo.email || '').trim().toLowerCase();
      emailVerified = emailVerified || userInfo.email_verified === true || userInfo.email_verified === 'true';
    }
  }

  if (!sub || !email || !emailVerified) {
    throw new AppError(
      401,
      'Tài khoản Google chưa xác minh email hoặc không cung cấp email.',
      'GOOGLE_EMAIL_UNVERIFIED'
    );
  }

  return { sub, email };
}

