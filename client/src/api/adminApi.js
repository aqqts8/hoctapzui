import api from './axios';

export const adminApi = {
  getExams: (params = {}) => api.get('/admin/exams', { params }).then((r) => r.data),
  getExamDetail: (id) => api.get(`/admin/exams/${id}`).then((r) => r.data),
  approveExam: (id) => api.post(`/admin/exams/${id}/approve`).then((r) => r.data),
  rejectExam: (id, reason) => api.post(`/admin/exams/${id}/reject`, { reason }).then((r) => r.data),
  removeFromBank: (id, reason) =>
    api.post(`/admin/exams/${id}/remove-from-bank`, { reason }).then((r) => r.data),
  getOverview: () => api.get('/admin/overview').then((r) => r.data),
  getUsers: (params = {}) => api.get('/admin/users', { params }).then((r) => r.data),
  updateUser: (id, payload) => api.patch(`/admin/users/${id}`, payload).then((r) => r.data),
  getClasses: (params = {}) => api.get('/admin/classes', { params }).then((r) => r.data),
  deleteClass: (id) => api.delete(`/admin/classes/${id}`).then((r) => r.data),
};
