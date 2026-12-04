import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { authApi } from '../../api/authApi';
import { getApiErrorMessage } from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { resolvePostLoginRoute } from '../layout/ProtectedRoute';

const GIS_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';
let gisLoaderPromise = null;

function loadGoogleIdentityScript() {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('No window environment'));
  }
  if (window.google?.accounts?.oauth2 || window.google?.accounts?.id) {
    return Promise.resolve(window.google);
  }
  if (!gisLoaderPromise) {
    gisLoaderPromise = new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[src="${GIS_SCRIPT_SRC}"]`);
      if (existing) {
        existing.addEventListener('load', () => resolve(window.google));
        existing.addEventListener('error', () => reject(new Error('Không thể tải Google Sign-In.')));
        return;
      }
      const script = document.createElement('script');
      script.src = GIS_SCRIPT_SRC;
      script.async = true;
      script.defer = true;
      script.onload = () => resolve(window.google);
      script.onerror = () => {
        gisLoaderPromise = null;
        reject(new Error('Không thể tải thư viện Google Sign-In.'));
      };
      document.head.appendChild(script);
    });
  }
  return gisLoaderPromise;
}

function GoogleLogo() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.4c-.2 1.2-.9 2.3-1.9 3l3.1 2.4c1.8-1.7 2.9-4.1 2.9-7 0-.7-.1-1.4-.2-2H12z"
      />
      <path
        fill="#34A853"
        d="M12 21.5c2.6 0 4.8-.9 6.4-2.3l-3.1-2.4c-.9.6-2 1-3.3 1-2.5 0-4.7-1.7-5.5-4H3.3v2.5C4.9 19.5 8.2 21.5 12 21.5z"
      />
      <path
        fill="#4A90E2"
        d="M6.5 13.8c-.2-.6-.3-1.2-.3-1.8s.1-1.2.3-1.8V7.7H3.3C2.6 9 2.2 10.5 2.2 12s.4 3 1.1 4.3l3.2-2.5z"
      />
      <path
        fill="#FBBC05"
        d="M12 6.2c1.4 0 2.7.5 3.7 1.4l2.8-2.8C16.8 3.2 14.6 2.5 12 2.5 8.2 2.5 4.9 4.5 3.3 7.7l3.2 2.5c.8-2.3 3-4 5.5-4z"
      />
    </svg>
  );
}

export function GoogleSignInButton({ fromLocation, onError }) {
  const { loginWithGoogle } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const tokenClientRef = useRef(null);
  const onErrorRef = useRef(onError);
  const fromRef = useRef(fromLocation);
  const loginWithGoogleRef = useRef(loginWithGoogle);
  const navigateRef = useRef(navigate);
  const toastRef = useRef(toast);

  const [clientId, setClientId] = useState(
    () => String(import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim()
  );
  const [checkingConfig, setCheckingConfig] = useState(
    () => !String(import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim()
  );
  const [submitting, setSubmitting] = useState(false);
  const [unconfiguredNotice, setUnconfiguredNotice] = useState(false);

  useEffect(() => {
    onErrorRef.current = onError;
    fromRef.current = fromLocation;
    loginWithGoogleRef.current = loginWithGoogle;
    navigateRef.current = navigate;
    toastRef.current = toast;
  }, [onError, fromLocation, loginWithGoogle, navigate, toast]);

  useEffect(() => {
    let active = true;
    if (clientId) {
      setCheckingConfig(false);
      return undefined;
    }

    authApi
      .getGoogleConfig()
      .then((res) => {
        if (!active) return;
        if (res?.enabled && res?.clientId) {
          setClientId(String(res.clientId).trim());
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setCheckingConfig(false);
      });

    return () => {
      active = false;
    };
  }, [clientId]);

  const completeBackendAuth = async (authPayload) => {
    setSubmitting(true);
    onErrorRef.current?.('');
    try {
      const result = await loginWithGoogleRef.current(authPayload);
      if (result?.requiresProfileCompletion) {
        toastRef.current.info('Vui lòng nhập họ tên, lớp và trường học để hoàn tất.');
        navigateRef.current('/complete-profile', {
          replace: true,
          state: { from: fromRef.current, email: result.email },
        });
        return;
      }
      if (result?.user) {
        toastRef.current.success('Đăng nhập bằng Google thành công.');
        navigateRef.current(resolvePostLoginRoute(result.user.role, fromRef.current), {
          replace: true,
        });
      }
    } catch (err) {
      onErrorRef.current?.(
        getApiErrorMessage(err, 'Không thể đăng nhập bằng Google. Vui lòng thử lại.')
      );
    } finally {
      setSubmitting(false);
    }
  };

  const createTokenClient = (googleObj) =>
    googleObj.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: 'openid email',
      callback: async (tokenResponse) => {
        if (!tokenResponse?.access_token) {
          setSubmitting(false);
          onErrorRef.current?.('Không nhận được mã xác thực từ Google.');
          return;
        }
        await completeBackendAuth({ accessToken: tokenResponse.access_token });
      },
      error_callback: (err) => {
        setSubmitting(false);
        if (err?.type === 'popup_failed_to_open') {
          onErrorRef.current?.(
            'Trình duyệt đang chặn cửa sổ đăng nhập Google. Vui lòng cho phép popup.'
          );
        }
      },
    });

  useEffect(() => {
    if (!clientId) return undefined;
    let active = true;

    loadGoogleIdentityScript()
      .then((googleObj) => {
        if (!active || !googleObj?.accounts?.oauth2?.initTokenClient) return;
        tokenClientRef.current = createTokenClient(googleObj);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [clientId]);

  const handleClick = async () => {
    onErrorRef.current?.('');
    if (!clientId) {
      setUnconfiguredNotice(true);
      return;
    }

    if (tokenClientRef.current) {
      setSubmitting(true);
      try {
        tokenClientRef.current.requestAccessToken({ prompt: 'select_account' });
      } catch (err) {
        setSubmitting(false);
        onErrorRef.current?.(err?.message || 'Không thể mở cửa sổ đăng nhập Google.');
      }
      return;
    }

    setSubmitting(true);
    try {
      const googleObj = await loadGoogleIdentityScript();
      if (googleObj?.accounts?.oauth2?.initTokenClient) {
        tokenClientRef.current = createTokenClient(googleObj);
        tokenClientRef.current.requestAccessToken({ prompt: 'select_account' });
        return;
      }
      setSubmitting(false);
      onErrorRef.current?.('Trình duyệt chưa tải được thư viện Google Sign-In. Vui lòng thử lại.');
    } catch (err) {
      setSubmitting(false);
      onErrorRef.current?.(err?.message || 'Không thể tải Google Sign-In.');
    }
  };

  return (
    <div className="space-y-2.5">
      <button
        type="button"
        disabled={checkingConfig || submitting}
        onClick={handleClick}
        className="flex h-10 w-full items-center justify-center gap-2.5 rounded-md border border-[#E2E8F0] bg-white px-4 text-sm font-medium text-[#0F172A] hover:bg-slate-50 transition-colors disabled:opacity-60"
      >
        <GoogleLogo />
        <span>
          {submitting
            ? 'Đang xác thực với Google...'
            : checkingConfig
              ? 'Đang kiểm tra Google Sign-In...'
              : 'Đăng nhập với tài khoản google'}
        </span>
      </button>

      {unconfiguredNotice && !clientId && (
        <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          Đăng nhập bằng Google chưa được kích hoạt: hãy cấu hình biến môi trường{' '}
          <code className="rounded bg-amber-100 px-1 py-0.5 font-mono">GOOGLE_CLIENT_ID</code> trên
          server (và thêm tên miền web vào Authorized JavaScript origins trên Google Cloud Console).
        </div>
      )}
    </div>
  );
}
