import api from './axios';

export const classApi = {
  getAll: () => api.get('/classes').then((r) => r.data),
  getById: (id) => api.get(`/classes/${id}`).then((r) => r.data),
  create: (payload) => api.post('/classes', payload).then((r) => r.data),
  update: (id, payload) => api.put(`/classes/${id}`, payload).then((r) => r.data),
  remove: (id) => api.delete(`/classes/${id}`).then((r) => r.data),
  join: (joinCode) => api.post('/classes/join', { joinCode }).then((r) => r.data),
  removeStudent: (classId, studentId) =>
    api.delete(`/classes/${classId}/students/${studentId}`).then((r) => r.data),
  addCoTeacher: (classId, email) =>
    api.post(`/classes/${classId}/co-teachers`, { email }).then((r) => r.data),
  removeCoTeacher: (classId, teacherId) =>
    api.delete(`/classes/${classId}/co-teachers/${teacherId}`).then((r) => r.data),
  exportGradebook: (classId) =>
    api.get(`/classes/${classId}/gradebook/export`, { responseType: 'blob' }),
};
