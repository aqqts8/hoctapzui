import { Notification } from '../models/Notification.js';
import { isValidObjectId } from '../utils/sanitize.js';

export async function notifyUsers({
  userIds = [],
  type = 'info',
  title = '',
  message = '',
  link = '',
  metadata = {},
} = {}) {
  try {
    const cleanTitle = String(title || '').trim();
    if (!cleanTitle || !Array.isArray(userIds) || userIds.length === 0) {
      return [];
    }

    const uniqueIds = [...new Set(userIds.map((id) => String(id || '')).filter(isValidObjectId))];
    if (uniqueIds.length === 0) {
      return [];
    }

    const docs = uniqueIds.map((userId) => ({
      userId,
      type: String(type || 'info').trim().slice(0, 60),
      title: cleanTitle.slice(0, 200),
      message: String(message || '').trim().slice(0, 1000),
      link: String(link || '').trim().slice(0, 500),
      isRead: false,
      metadata: metadata && typeof metadata === 'object' ? metadata : {},
    }));

    return await Notification.insertMany(docs, { ordered: false });
  } catch (err) {
    console.error('[NotificationService Error]', err?.message || err);
    return [];
  }
}
