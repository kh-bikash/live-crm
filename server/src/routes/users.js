import { Router } from 'express';
import { prisma } from '../db.js';
import { asyncHandler } from '../lib/errors.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);

/** Directory used by the assignment picker. Never exposes password hashes. */
router.get(
  '/',
  asyncHandler(async (_req, res) => {
    const users = await prisma.user.findMany({
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        title: true,
        _count: { select: { assignments: true } },
      },
      orderBy: { name: 'asc' },
    });
    res.json({
      items: users.map(({ _count, ...user }) => ({ ...user, assignmentCount: _count.assignments })),
    });
  }),
);

export default router;
