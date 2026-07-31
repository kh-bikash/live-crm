import { Router } from 'express';
import { z } from 'zod';
import { CONTACT_STATUSES } from '../constants.js';
import { prisma } from '../db.js';
import { contactScope } from '../lib/access.js';
import { asyncHandler, notFound } from '../lib/errors.js';
import { parse } from '../lib/validate.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

const contactSchema = z.object({
  firstName: z.string().min(1, 'First name is required').max(80),
  lastName: z.string().min(1, 'Last name is required').max(80),
  email: z.string().email().optional().nullable().or(z.literal('')),
  phone: z.string().max(40).optional().nullable(),
  title: z.string().max(80).optional().nullable(),
  status: z.enum(CONTACT_STATUSES).default('LEAD'),
  companyId: z.string().optional().nullable().or(z.literal('')),
});

const normalise = (data) => ({
  ...data,
  email: data.email === '' ? null : data.email,
  companyId: data.companyId === '' ? null : data.companyId,
});

const assignmentInclude = {
  assignments: {
    include: { user: { select: { id: true, name: true, email: true, title: true } } },
    orderBy: { createdAt: 'asc' },
  },
  company: { select: { id: true, name: true } },
};

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { q, companyId, mine } = req.query;

    const where = { AND: [contactScope(req.user)] };
    if (companyId) where.AND.push({ companyId: String(companyId) });
    if (mine === 'true') where.AND.push({ assignments: { some: { userId: req.user.id } } });
    if (q) {
      const term = String(q);
      where.AND.push({
        OR: [
          { firstName: { contains: term } },
          { lastName: { contains: term } },
          { email: { contains: term } },
        ],
      });
    }

    const items = await prisma.contact.findMany({
      where,
      include: assignmentInclude,
      orderBy: { updatedAt: 'desc' },
    });
    res.json({ items });
  }),
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const contact = await prisma.contact.findFirst({
      where: { AND: [{ id: req.params.id }, contactScope(req.user)] },
      include: { ...assignmentInclude, createdBy: { select: { id: true, name: true } } },
    });
    if (!contact) throw notFound('Contact not found');
    res.json({ contact });
  }),
);

router.post(
  '/',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const data = normalise(parse(contactSchema, req.body));
    const contact = await prisma.contact.create({
      data: { ...data, createdById: req.user.id },
      include: assignmentInclude,
    });
    res.status(201).json({ contact });
  }),
);

router.patch(
  '/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const data = normalise(parse(contactSchema.partial(), req.body));
    const contact = await prisma.contact.update({
      where: { id: req.params.id },
      data,
      include: assignmentInclude,
    });
    res.json({ contact });
  }),
);

router.delete(
  '/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    await prisma.contact.delete({ where: { id: req.params.id } });
    res.status(204).end();
  }),
);

export default router;
