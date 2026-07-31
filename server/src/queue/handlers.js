import { config } from '../config.js';
import { prisma } from '../db.js';
import { ASSIGNMENT_ROLE_LABELS } from '../constants.js';
import { createNotification } from '../services/notifications.js';
import { enqueue } from './queue.js';

/** Human label + client route for whichever record an assignment points at. */
export function describeTarget(assignment) {
  if (assignment.entityType === 'COMPANY' && assignment.company) {
    return {
      name: assignment.company.name,
      entityId: assignment.company.id,
      link: `/companies/${assignment.company.id}`,
    };
  }
  if (assignment.entityType === 'CONTACT' && assignment.contact) {
    const { contact } = assignment;
    return {
      name: `${contact.firstName} ${contact.lastName}`.trim(),
      entityId: contact.id,
      link: `/contacts/${contact.id}`,
    };
  }
  return null;
}

const assignmentWithRelations = (id) =>
  prisma.assignment.findUnique({
    where: { id },
    include: {
      company: { select: { id: true, name: true } },
      contact: { select: { id: true, firstName: true, lastName: true } },
      assignedBy: { select: { id: true, name: true } },
      user: { select: { id: true, name: true } },
    },
  });

/**
 * Fired by the queue right after an assignment is committed.
 * Creates the recipient's notification and schedules a delayed follow-up.
 */
async function handleAssignmentNotify(payload) {
  const assignment = await assignmentWithRelations(payload.assignmentId);
  // The record may have been deleted between enqueue and processing.
  if (!assignment) return { skipped: 'assignment no longer exists' };

  const target = describeTarget(assignment);
  if (!target) return { skipped: 'assignment target missing' };

  const roleLabel = ASSIGNMENT_ROLE_LABELS[assignment.role] ?? assignment.role;
  const actorName = assignment.assignedBy?.name ?? 'The system';
  const isChange = payload.kind === 'role_changed';

  await createNotification({
    userId: assignment.userId,
    actorId: assignment.assignedById,
    type: isChange ? 'ASSIGNMENT_ROLE_CHANGED' : 'ASSIGNMENT_CREATED',
    title: isChange ? `Your role on ${target.name} changed` : `You have been assigned to ${target.name}`,
    body: isChange
      ? `${actorName} changed your role on ${target.name} to ${roleLabel}.`
      : `${actorName} assigned you to ${target.name} as ${roleLabel}.`,
    entityType: assignment.entityType,
    entityId: target.entityId,
    link: target.link,
  });

  // Chain the background follow-up: "you were assigned X a while ago, act on it".
  await enqueue({
    type: 'FOLLOW_UP_REMINDER',
    payload: { assignmentId: assignment.id },
    runAt: new Date(Date.now() + config.worker.followUpDelayMs),
  });

  return { notified: assignment.userId, followUpScheduled: true };
}

/** Assignment was revoked — the row is gone, so the payload carries a snapshot. */
async function handleAssignmentRemoved(payload) {
  const { userId, actorId, actorName, entityType, entityId, entityName, role } = payload;
  const roleLabel = ASSIGNMENT_ROLE_LABELS[role] ?? role;

  await createNotification({
    userId,
    actorId: actorId ?? null,
    type: 'ASSIGNMENT_REMOVED',
    title: `You were removed from ${entityName}`,
    body: `${actorName ?? 'An admin'} removed your ${roleLabel} assignment on ${entityName}.`,
    entityType,
    entityId,
    link: null,
  });

  return { notified: userId };
}

/** Delayed nudge queued by handleAssignmentNotify; also used by the scheduler. */
async function handleFollowUpReminder(payload) {
  const assignment = await assignmentWithRelations(payload.assignmentId);
  if (!assignment) return { skipped: 'assignment no longer exists' };

  const target = describeTarget(assignment);
  if (!target) return { skipped: 'assignment target missing' };

  await createNotification({
    userId: assignment.userId,
    actorId: null, // system-generated
    type: 'FOLLOW_UP_REMINDER',
    title: `Follow up on ${target.name}`,
    body: `You are the ${
      ASSIGNMENT_ROLE_LABELS[assignment.role] ?? assignment.role
    } for ${target.name}. Log an update or schedule the next touchpoint.`,
    entityType: assignment.entityType,
    entityId: target.entityId,
    link: target.link,
  });

  return { notified: assignment.userId };
}

/** Periodic roll-up of everything a user currently owns. */
async function handleDailyDigest(payload) {
  const { userId } = payload;
  const [companies, contacts] = await Promise.all([
    prisma.assignment.count({ where: { userId, entityType: 'COMPANY' } }),
    prisma.assignment.count({ where: { userId, entityType: 'CONTACT' } }),
  ]);

  if (companies === 0 && contacts === 0) return { skipped: 'nothing assigned' };

  await createNotification({
    userId,
    actorId: null,
    type: 'DIGEST',
    title: 'Your portfolio summary',
    body: `You are assigned to ${companies} ${
      companies === 1 ? 'company' : 'companies'
    } and ${contacts} ${contacts === 1 ? 'contact' : 'contacts'}.`,
    link: '/my-book',
  });

  return { notified: userId };
}

export const handlers = {
  ASSIGNMENT_NOTIFY: handleAssignmentNotify,
  ASSIGNMENT_REMOVED: handleAssignmentRemoved,
  FOLLOW_UP_REMINDER: handleFollowUpReminder,
  DAILY_DIGEST: handleDailyDigest,
};
