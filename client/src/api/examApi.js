import api from './axios';

export const examApi = {
  getAll: (params = {}) => api.get('/exams', { params }).then((r) => r.data),
  getPublicCatalog: (params = {}) => api.get('/exams/public', { params }).then((r) => r.data),
  getPublicInfo: (id) => api.get(`/exams/${id}/public-info`).then((r) => r.data),
  togglePublic: (id, isPublic) =>
    api.patch(`/exams/${id}/public`, { isPublic }).then((r) => r.data),
  getById: (id) => api.get(`/exams/${id}`).then((r) => r.data),
  create: (payload) => api.post('/exams', payload).then((r) => r.data),
  update: (id, payload) => api.put(`/exams/${id}`, payload).then((r) => r.data),
  remove: (id) => api.delete(`/exams/${id}`).then((r) => r.data),
  clone: (id, payload = {}) => api.post(`/exams/${id}/clone`, payload).then((r) => r.data),
  checkDuplicates: (payload) => api.post('/exams/check-duplicates', payload).then((r) => r.data),
  submitForReview: (id) => api.post(`/exams/${id}/submit-review`).then((r) => r.data),
  withdrawReview: (id) => api.post(`/exams/${id}/withdraw-review`).then((r) => r.data),
  getPublicBank: (params = {}) => api.get('/exams/bank', { params }).then((r) => r.data),
  getPublicBankExam: (id) => api.get(`/exams/bank/${id}`).then((r) => r.data),
  parseText: (rawText) => api.post('/exams/parse-text', { rawText }).then((r) => r.data),
  getResults: (id, params = {}) =>
    api.get(`/exams/${id}/results`, { params }).then((r) => r.data),
  exportResults: (id, params = {}) =>
    api.get(`/exams/${id}/results/export`, { params, responseType: 'blob' }),
};
