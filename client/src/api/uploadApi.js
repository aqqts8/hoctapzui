import api from './axios';

export async function uploadMedia(file) {
  const formData = new FormData();
  formData.append('file', file);
  const response = await api.post('/uploads/media', formData);
  return response.data;
}

export const uploadApi = {
  uploadMedia,
};
