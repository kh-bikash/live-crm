import { prisma } from '../db.js';
import { emitToUser } from '../realtime.js';

const NOTIFICATION_INCLUDE = {
  actor: { select: { id: true, name: true, email: true } },
};

/**
 * Persist-then-push. The row is written first so a notification survives a
 * socket being offline, a refresh, or a server restart; the emit is a
 * best-effort live delivery on top of durable state.
 */
export async function createNotification({
  userId,
  actorId = null,
  type,
  title,
  body,
  entityType = null,
  entityId = null,
  link = null,
}) {
  const notification = await prisma.notification.create({
    data: { userId, actorId, type, title, body, entityType, entityId, link },
    include: NOTIFICATION_INCLUDE,
  });

  const unreadCount = await countUnread(userId);
  emitToUser(userId, 'notification:new', { notification, unreadCount });

  return notification;
}

export const countUnread = (userId) =>
  prisma.notification.count({ where: { userId, readAt: null } });

export async function listNotifications(userId, { status = 'all', limit = 50, cursor } = {}) {
  const where = { userId };
  if (status === 'unread') where.readAt = null;
  if (status === 'read') where.readAt = { not: null };

  const items = await prisma.notification.findMany({
    where,
    include: NOTIFICATION_INCLUDE,
    orderBy: { createdAt: 'desc' },
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  });

  const hasMore = items.length > limit;
  return {
    items: hasMore ? items.slice(0, limit) : items,
    nextCursor: hasMore ? items[limit - 1].id : null,
  };
}

/** Marks one notification read. Scoped by userId so nobody can touch another user's row. */
export async function markRead(userId, notificationId) {
  const result = await prisma.notification.updateMany({
    where: { id: notificationId, userId, readAt: null },
    data: { readAt: new Date() },
  });

  const unreadCount = await countUnread(userId);
  // Keep the user's other tabs in sync.
  emitToUser(userId, 'notification:read', { id: notificationId, unreadCount });

  return { updated: result.count, unreadCount };
}

export async function markAllRead(userId) {
  const result = await prisma.notification.updateMany({
    where: { userId, readAt: null },
    data: { readAt: new Date() },
  });

  emitToUser(userId, 'notification:read-all', { unreadCount: 0 });
  return { updated: result.count, unreadCount: 0 };
}
