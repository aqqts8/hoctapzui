import api from './axios';

export const attemptApi = {
  startExam: (examId, payload = {}) =>
    api.post(`/exams/${examId}/start`, payload).then((r) => r.data),
  saveProgress: (attemptId, payload) =>
    api.patch(`/attempts/${attemptId}/progress`, payload).then((r) => r.data),
  logTabSwitch: (attemptId, reason) =>
    api.post(`/attempts/${attemptId}/tab-switch`, { reason }).then((r) => r.data),
  submit: (attemptId, payload = {}) =>
    api.post(`/attempts/${attemptId}/submit`, payload).then((r) => r.data),
  getResult: (attemptId) => api.get(`/attempts/${attemptId}/result`).then((r) => r.data),
  manualGrade: (attemptId, grades) =>
    api.patch(`/attempts/${attemptId}/manual-grade`, { grades }).then((r) => r.data),
};
