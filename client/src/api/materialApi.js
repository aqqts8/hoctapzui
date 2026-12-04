import api from './axios';

export const materialApi = {
  getMeta: () => api.get('/materials/meta').then((r) => r.data),
  getAll: (params = {}) => api.get('/materials', { params }).then((r) => r.data),
  getById: (id) => api.get(`/materials/${id}`).then((r) => r.data),
  create: (formData) => api.post('/materials', formData).then((r) => r.data),
  update: (id, formData) => api.put(`/materials/${id}`, formData).then((r) => r.data),
  remove: (id) => api.delete(`/materials/${id}`).then((r) => r.data),
  toggleComplete: (id, completed = true) =>
    api.post(`/materials/${id}/complete`, { completed }).then((r) => r.data),
  downloadAttachment: (id) =>
    api.get(`/materials/${id}/attachment`, { responseType: 'blob' }),
};

