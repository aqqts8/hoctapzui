import api from './axios';

export const questionBankApi = {
  getMeta: () => api.get('/question-bank/meta').then((r) => r.data),
  list: (params = {}) => api.get('/question-bank', { params }).then((r) => r.data),
  create: (payload) => api.post('/question-bank', payload).then((r) => r.data),
  bulkCreate: (payload) => api.post('/question-bank/bulk', payload).then((r) => r.data),
  update: (id, payload) => api.put(`/question-bank/${id}`, payload).then((r) => r.data),
  remove: (id) => api.delete(`/question-bank/${id}`).then((r) => r.data),
  bulkDelete: (ids) => api.post('/question-bank/bulk-delete', { ids }).then((r) => r.data),
  copyToPersonal: (questionIds) =>
    api.post('/question-bank/copy-to-personal', { questionIds }).then((r) => r.data),
  drawRandom: (payload) => api.post('/question-bank/draw', payload).then((r) => r.data),
  parseDocument: (file, mode = 'auto') => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('mode', mode);
    return api.post('/question-bank/parse-document', formData).then((r) => r.data);
  },
  downloadExcelTemplate: () =>
    api.get('/question-bank/template/excel', { responseType: 'blob' }),
  downloadTextTemplate: () =>
    api.get('/question-bank/template/text', { responseType: 'blob' }),
  downloadJsonTemplate: () =>
    api.get('/question-bank/template/json', { responseType: 'blob' }),
};

