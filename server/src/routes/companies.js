import { Router } from 'express';
import { z } from 'zod';
import { COMPANY_STATUSES } from '../constants.js';
import { prisma } from '../db.js';
import { companyScope } from '../lib/access.js';
import { asyncHandler, notFound } from '../lib/errors.js';
import { parse } from '../lib/validate.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

const companySchema = z.object({
  name: z.string().min(1, 'Name is required').max(120),
  domain: z.string().max(120).optional().nullable(),
  industry: z.string().max(80).optional().nullable(),
  status: z.enum(COMPANY_STATUSES).default('PROSPECT'),
  annualValue: z.coerce.number().int().min(0).default(0),
  notes: z.string().max(2000).optional().nullable(),
});

const assignmentInclude = {
  assignments: {
    include: { user: { select: { id: true, name: true, email: true, title: true } } },
    orderBy: { createdAt: 'asc' },
  },
};

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { q, status, mine } = req.query;

    const where = { AND: [companyScope(req.user)] };
    if (q) where.AND.push({ name: { contains: String(q) } });
    if (status) where.AND.push({ status: String(status) });
    if (mine === 'true') where.AND.push({ assignments: { some: { userId: req.user.id } } });

    const items = await prisma.company.findMany({
      where,
      include: { ...assignmentInclude, _count: { select: { contacts: true } } },
      orderBy: { updatedAt: 'desc' },
    });

    res.json({
      items: items.map(({ _count, ...company }) => ({ ...company, contactCount: _count.contacts })),
    });
  }),
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const company = await prisma.company.findFirst({
      where: { AND: [{ id: req.params.id }, companyScope(req.user)] },
      include: {
        ...assignmentInclude,
        contacts: { orderBy: { createdAt: 'desc' } },
        createdBy: { select: { id: true, name: true } },
      },
    });
    if (!company) throw notFound('Company not found');
    res.json({ company });
  }),
);

router.post(
  '/',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const data = parse(companySchema, req.body);
    const company = await prisma.company.create({
      data: { ...data, createdById: req.user.id },
      include: assignmentInclude,
    });
    res.status(201).json({ company });
  }),
);

router.patch(
  '/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const data = parse(companySchema.partial(), req.body);
    const company = await prisma.company.update({
      where: { id: req.params.id },
      data,
      include: assignmentInclude,
    });
    res.json({ company });
  }),
);

router.delete(
  '/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    await prisma.company.delete({ where: { id: req.params.id } });
    res.status(204).end();
  }),
);

export default router;
