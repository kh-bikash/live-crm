import { Router } from 'express';
import { asyncHandler } from '../lib/errors.js';
import {
  countUnread,
  listNotifications,
  markAllRead,
  markRead,
} from '../services/notifications.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

// Every handler below is scoped to req.user.id — a notification can only ever
// be read or mutated by its own recipient.

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const status = ['all', 'unread', 'read'].includes(String(req.query.status))
      ? String(req.query.status)
      : 'all';
    const limit = Math.min(Number(req.query.limit ?? 30), 100);

    const { items, nextCursor } = await listNotifications(req.user.id, {
      status,
      limit,
      cursor: req.query.cursor ? String(req.query.cursor) : undefined,
    });

    res.json({ items, nextCursor, unreadCount: await countUnread(req.user.id) });
  }),
);

router.get(
  '/unread-count',
  asyncHandler(async (req, res) => {
    res.json({ unreadCount: await countUnread(req.user.id) });
  }),
);

router.patch(
  '/:id/read',
  asyncHandler(async (req, res) => {
    res.json(await markRead(req.user.id, req.params.id));
  }),
);

router.post(
  '/read-all',
  asyncHandler(async (req, res) => {
    res.json(await markAllRead(req.user.id));
  }),
);

export default router;
