import axios from 'axios';

export const TOKEN_KEY = 'token';
export const USER_KEY = 'user';
export const SESSION_NOTICE_KEY = 'session_notice';
const GUEST_EXAM_PREFIX = 'guest_token_exam_';
const GUEST_ATTEMPT_PREFIX = 'guest_token_attempt_';

export function saveGuestAttemptSession({ examId, attemptId, guestToken }) {
  if (!guestToken) return;
  try {
    if (examId) sessionStorage.setItem(`${GUEST_EXAM_PREFIX}${examId}`, guestToken);
    if (attemptId) sessionStorage.setItem(`${GUEST_ATTEMPT_PREFIX}${attemptId}`, guestToken);
  } catch {
    // Ignore storage quota issues
  }
}

export function clearGuestExamSession(examId) {
  if (!examId) return;
  try {
    sessionStorage.removeItem(`${GUEST_EXAM_PREFIX}${examId}`);
  } catch {
    // Ignore
  }
}

export function getGuestTokenForAttempt(attemptId) {
  if (!attemptId) return '';
  try {
    return sessionStorage.getItem(`${GUEST_ATTEMPT_PREFIX}${attemptId}`) || '';
  } catch {
    return '';
  }
}

export function getGuestTokenForExam(examId) {
  if (!examId) return '';
  try {
    return sessionStorage.getItem(`${GUEST_EXAM_PREFIX}${examId}`) || '';
  } catch {
    return '';
  }
}

function resolveGuestTokenForRequest(url = '') {
  const attemptMatch = String(url).match(/\/attempts\/([^/]+)/);
  if (attemptMatch?.[1]) {
    return getGuestTokenForAttempt(attemptMatch[1]);
  }
  const examMatch = String(url).match(/\/exams\/([^/]+)\/(?:start|public-info)/);
  if (examMatch?.[1]) {
    return getGuestTokenForExam(examMatch[1]);
  }
  if (String(url).includes('/uploads/media') && typeof window !== 'undefined') {
    const pathMatch = window.location.pathname.match(/\/exams\/([^/]+)\/take/);
    if (pathMatch?.[1]) {
      return getGuestTokenForExam(pathMatch[1]);
    }
  }
  return '';
}

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api',
  timeout: 45000,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem(TOKEN_KEY);
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    } else if (!config.headers['X-Guest-Token']) {
      const guestToken = resolveGuestTokenForRequest(config.url);
      if (guestToken) {
        config.headers['X-Guest-Token'] = guestToken;
      }
    }
    if (config.data instanceof FormData) {
      delete config.headers['Content-Type'];
    }
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const requestUrl = error.config?.url || '';
    const currentPath = window.location.pathname;
    const isAuthAttempt =
      requestUrl.includes('/auth/login') ||
      requestUrl.includes('/auth/register') ||
      requestUrl.includes('/auth/google');
    const isAuthPage =
      currentPath === '/login' ||
      currentPath === '/register' ||
      currentPath === '/complete-profile' ||
      currentPath === '/forgot-password' ||
      currentPath === '/reset-password';
    const isPublicEndpoint =
      requestUrl.includes('/exams/public') || requestUrl.includes('/public-info');
    const isGuestExamRoute =
      currentPath === '/public-exams' ||
      /^(\/student)?\/exams\/[^/]+\/take$/.test(currentPath) ||
      /^(\/student)?\/attempts\/[^/]+\/result$/.test(currentPath);
    const hadStoredToken = Boolean(localStorage.getItem(TOKEN_KEY));

    if (
      status === 401 &&
      !isAuthAttempt &&
      !isAuthPage &&
      !isPublicEndpoint &&
      (hadStoredToken || !isGuestExamRoute)
    ) {
      if (error.response?.data?.code === 'SESSION_REPLACED') {
        sessionStorage.setItem(
          SESSION_NOTICE_KEY,
          error.response?.data?.message ||
            'Tài khoản đã được đăng nhập trên thiết bị khác. Vui lòng đăng nhập lại.'
        );
      }
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
      window.dispatchEvent(new Event('auth:unauthorized'));
      window.location.replace('/login');
    }

    return Promise.reject(error);
  }
);

export function getApiErrorMessage(error, fallback = 'Đã xảy ra lỗi, vui lòng thử lại.') {
  if (error?.response?.data?.message) {
    return error.response.data.message;
  }
  if (Array.isArray(error?.response?.data?.errors) && error.response.data.errors.length > 0) {
    return error.response.data.errors.join(', ');
  }
  if (error?.code === 'ECONNABORTED') {
    return 'Yêu cầu quá thời gian chờ. Máy chủ có thể đang khởi động hoặc mạng không ổn định, vui lòng thử lại.';
  }
  if (error?.message === 'Network Error') {
    return 'Không thể kết nối đến máy chủ. Vui lòng kiểm tra kết nối mạng.';
  }
  return fallback;
}

export default api;
