import { Router } from 'express';
import { z } from 'zod';
import { ASSIGNMENT_ROLES, ENTITY_TYPES } from '../constants.js';
import { prisma } from '../db.js';
import { asyncHandler, badRequest, notFound } from '../lib/errors.js';
import { parse } from '../lib/validate.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { enqueue } from '../queue/queue.js';
import { drainNow } from '../queue/worker.js';
import { describeTarget } from '../queue/handlers.js';

const router = Router();
router.use(requireAuth);

const createSchema = z.object({
  userId: z.string().min(1),
  entityType: z.enum(ENTITY_TYPES),
  entityId: z.string().min(1),
  role: z.enum(ASSIGNMENT_ROLES),
});

const assignmentInclude = {
  user: { select: { id: true, name: true, email: true, title: true } },
  assignedBy: { select: { id: true, name: true } },
  company: { select: { id: true, name: true, status: true, industry: true } },
  contact: {
    select: { id: true, firstName: true, lastName: true, title: true, status: true },
  },
};

/** Everything assigned to the caller — powers the "My book" page. */
router.get(
  '/mine',
  asyncHandler(async (req, res) => {
    const items = await prisma.assignment.findMany({
      where: { userId: req.user.id },
      include: assignmentInclude,
      orderBy: { createdAt: 'desc' },
    });
    res.json({ items });
  }),
);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { entityType, entityId, userId } = req.query;
    const where = {};
    if (entityType) where.entityType = String(entityType);
    if (userId) where.userId = String(userId);
    if (entityId) {
      where.OR = [{ companyId: String(entityId) }, { contactId: String(entityId) }];
    }

    const items = await prisma.assignment.findMany({
      where,
      include: assignmentInclude,
      orderBy: { createdAt: 'desc' },
    });
    res.json({ items });
  }),
);

/**
 * Assign a user to a company or contact.
 *
 * Upsert semantics: assigning someone who already holds the record changes
 * their role (and notifies them about the change) instead of erroring.
 *
 * The assignment row and its notification job are written in one transaction —
 * see prisma/schema.prisma > Job for why.
 */
router.post(
  '/',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const { userId, entityType, entityId, role } = parse(createSchema, req.body);

    const [assignee, target] = await Promise.all([
      prisma.user.findUnique({ where: { id: userId }, select: { id: true, name: true } }),
      entityType === 'COMPANY'
        ? prisma.company.findUnique({ where: { id: entityId }, select: { id: true } })
        : prisma.contact.findUnique({ where: { id: entityId }, select: { id: true } }),
    ]);
    if (!assignee) throw notFound('Assignee not found');
    if (!target) throw notFound(`${entityType === 'COMPANY' ? 'Company' : 'Contact'} not found`);

    const link = entityType === 'COMPANY' ? { companyId: entityId } : { contactId: entityId };

    const existing = await prisma.assignment.findFirst({
      where: { userId, ...link },
      select: { id: true, role: true },
    });

    if (existing && existing.role === role) {
      // Idempotent: no state change, so no notification either.
      const assignment = await prisma.assignment.findUnique({
        where: { id: existing.id },
        include: assignmentInclude,
      });
      return res.status(200).json({ assignment, notificationQueued: false, unchanged: true });
    }

    const assignment = await prisma.$transaction(async (tx) => {
      const saved = existing
        ? await tx.assignment.update({
            where: { id: existing.id },
            data: { role, assignedById: req.user.id },
            include: assignmentInclude,
          })
        : await tx.assignment.create({
            data: {
              userId,
              entityType,
              role,
              assignedById: req.user.id,
              ...link,
            },
            include: assignmentInclude,
          });

      await enqueue(
        {
          type: 'ASSIGNMENT_NOTIFY',
          payload: { assignmentId: saved.id, kind: existing ? 'role_changed' : 'created' },
        },
        tx,
      );

      return saved;
    });

    // Respond immediately; nudge the worker so delivery feels instant rather
    // than waiting for the next poll tick.
    res.status(existing ? 200 : 201).json({ assignment, notificationQueued: true });
    setImmediate(() => {
      drainNow().catch((error) => console.error('[assignments] drain failed:', error.message));
    });
  }),
);

router.delete(
  '/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const assignment = await prisma.assignment.findUnique({
      where: { id: req.params.id },
      include: {
        company: { select: { id: true, name: true } },
        contact: { select: { id: true, firstName: true, lastName: true } },
      },
    });
    if (!assignment) throw notFound('Assignment not found');

    const target = describeTarget(assignment);
    if (!target) throw badRequest('Assignment is not linked to a valid record');

    await prisma.$transaction(async (tx) => {
      await tx.assignment.delete({ where: { id: assignment.id } });
      // Snapshot the details — the row is gone by the time the worker runs.
      await enqueue(
        {
          type: 'ASSIGNMENT_REMOVED',
          payload: {
            userId: assignment.userId,
            actorId: req.user.id,
            actorName: req.user.name,
            entityType: assignment.entityType,
            entityId: target.entityId,
            entityName: target.name,
            role: assignment.role,
          },
        },
        tx,
      );
    });

    res.status(200).json({ removed: assignment.id, notificationQueued: true });
    setImmediate(() => {
      drainNow().catch((error) => console.error('[assignments] drain failed:', error.message));
    });
  }),
);

export default router;
