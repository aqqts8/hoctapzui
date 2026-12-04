import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authApi } from '../api/authApi';
import { TOKEN_KEY, USER_KEY } from '../api/axios';

const AuthContext = createContext(null);
const GOOGLE_ONBOARDING_KEY = 'google_onboarding_pending';

export function readPendingGoogleOnboarding() {
  try {
    const raw = sessionStorage.getItem(GOOGLE_ONBOARDING_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.onboardingToken || !parsed?.email) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearPendingGoogleOnboarding() {
  try {
    sessionStorage.removeItem(GOOGLE_ONBOARDING_KEY);
  } catch {
    // Ignore storage errors
  }
}

function savePendingGoogleOnboarding(data) {
  try {
    sessionStorage.setItem(GOOGLE_ONBOARDING_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage errors
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const raw = localStorage.getItem(USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY));
  const [initializing, setInitializing] = useState(() => Boolean(localStorage.getItem(TOKEN_KEY)));

  const clearSession = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    setToken(null);
    setUser(null);
  }, []);

  const setSession = useCallback((nextToken, nextUser) => {
    localStorage.setItem(TOKEN_KEY, nextToken);
    localStorage.setItem(USER_KEY, JSON.stringify(nextUser));
    setToken(nextToken);
    setUser(nextUser);
  }, []);

  const updateUser = useCallback((nextUser) => {
    localStorage.setItem(USER_KEY, JSON.stringify(nextUser));
    setUser(nextUser);
  }, []);

  useEffect(() => {
    const handleUnauthorized = () => {
      clearSession();
    };
    window.addEventListener('auth:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('auth:unauthorized', handleUnauthorized);
  }, [clearSession]);

  useEffect(() => {
    let active = true;
    async function verifySession() {
      if (!token) {
        setInitializing(false);
        return;
      }
      try {
        const data = await authApi.getMe();
        if (active && data?.user) {
          updateUser(data.user);
        }
      } catch {
        if (active) {
          clearSession();
        }
      } finally {
        if (active) {
          setInitializing(false);
        }
      }
    }
    verifySession();
    return () => {
      active = false;
    };
  }, [token, clearSession, updateUser]);

  const login = useCallback(
    async (credentials) => {
      const data = await authApi.login(credentials);
      setSession(data.token, data.user);
      return data.user;
    },
    [setSession]
  );

  const register = useCallback(
    async (payload) => {
      const data = await authApi.register(payload);
      clearPendingGoogleOnboarding();
      setSession(data.token, data.user);
      return data.user;
    },
    [setSession]
  );

  const loginWithGoogle = useCallback(
    async (credential) => {
      const data = await authApi.googleAuth(credential);
      if (data?.requiresProfileCompletion) {
        savePendingGoogleOnboarding({
          onboardingToken: data.onboardingToken,
          email: data.email,
        });
        return {
          requiresProfileCompletion: true,
          onboardingToken: data.onboardingToken,
          email: data.email,
        };
      }
      clearPendingGoogleOnboarding();
      setSession(data.token, data.user);
      return {
        requiresProfileCompletion: false,
        user: data.user,
      };
    },
    [setSession]
  );

  const completeGoogleProfile = useCallback(
    async (payload) => {
      const pending = readPendingGoogleOnboarding();
      const onboardingToken = payload?.onboardingToken || pending?.onboardingToken;
      const data = await authApi.completeGoogleProfile({
        ...payload,
        onboardingToken,
      });
      clearPendingGoogleOnboarding();
      setSession(data.token, data.user);
      return data.user;
    },
    [setSession]
  );

  const logout = useCallback(() => {
    if (localStorage.getItem(TOKEN_KEY)) {
      authApi.logout().catch(() => {});
    }
    clearPendingGoogleOnboarding();
    clearSession();
  }, [clearSession]);

  const value = useMemo(
    () => ({
      user,
      token,
      initializing,
      isAuthenticated: Boolean(token && user),
      login,
      loginWithGoogle,
      completeGoogleProfile,
      register,
      logout,
      updateUser,
    }),
    [
      user,
      token,
      initializing,
      login,
      loginWithGoogle,
      completeGoogleProfile,
      register,
      logout,
      updateUser,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
