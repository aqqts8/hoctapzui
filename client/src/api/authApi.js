import api from './axios';

export const authApi = {
  login: (payload) => api.post('/auth/login', payload).then((r) => r.data),
  register: (payload) => api.post('/auth/register', payload).then((r) => r.data),
  getGoogleConfig: () => api.get('/auth/google/config').then((r) => r.data),
  googleAuth: (payload) =>
    api
      .post('/auth/google', typeof payload === 'string' ? { credential: payload } : payload)
      .then((r) => r.data),
  completeGoogleProfile: (payload) =>
    api.post('/auth/google/complete', payload).then((r) => r.data),
  logout: () => api.post('/auth/logout').then((r) => r.data),
  getMe: () => api.get('/auth/me').then((r) => r.data),
  updateProfile: (payload) => api.put('/auth/profile', payload).then((r) => r.data),
  changePassword: (payload) => api.put('/auth/password', payload).then((r) => r.data),
  forgotPassword: ({ email }) =>
    api.post('/auth/forgot-password', { email }).then((r) => r.data),
  resetPassword: ({ token, newPassword }) =>
    api.post('/auth/reset-password', { token, newPassword }).then((r) => r.data),
};
