import express from 'express';
import { Notification } from '../models/Notification.js';
import { authenticate } from '../middleware/auth.js';
import { validateObjectId } from '../middleware/validateObjectId.js';
import { AppError, asyncHandler } from '../utils/errors.js';

const router = express.Router();

router.use(authenticate);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const rawLimit = Number(req.query?.limit);
    const limit = Number.isInteger(rawLimit) && rawLimit >= 1 ? Math.min(rawLimit, 100) : 30;
    const filter = { userId: req.user._id };
    if (req.query?.unreadOnly === 'true') {
      filter.isRead = false;
    }

    const [notifications, unreadCount] = await Promise.all([
      Notification.find(filter).sort({ createdAt: -1 }).limit(limit).lean(),
      Notification.countDocuments({ userId: req.user._id, isRead: false }),
    ]);

    return res.status(200).json({
      notifications,
      unreadCount,
    });
  })
);

router.patch(
  '/read-all',
  asyncHandler(async (req, res) => {
    await Notification.updateMany(
      { userId: req.user._id, isRead: false },
      { $set: { isRead: true } }
    );

    return res.status(200).json({
      unreadCount: 0,
      message: 'Đã đánh dấu tất cả thông báo là đã đọc.',
    });
  })
);

router.patch(
  '/:id/read',
  validateObjectId('id'),
  asyncHandler(async (req, res) => {
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, userId: req.user._id },
      { $set: { isRead: true } },
      { new: true }
    ).lean();

    if (!notification) {
      throw new AppError(404, 'Không tìm thấy thông báo.', 'NOTIFICATION_NOT_FOUND');
    }

    const unreadCount = await Notification.countDocuments({
      userId: req.user._id,
      isRead: false,
    });

    return res.status(200).json({
      notification,
      unreadCount,
    });
  })
);

export default router;
