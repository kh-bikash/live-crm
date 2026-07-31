/**
 * Boot-time seed guard for deployed environments.
 *
 * `npm run db:seed` wipes and re-seeds — correct for local dev, wrong for a
 * running deployment. This only seeds when the database is empty, so a restart
 * or redeploy never destroys data.
 */
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const users = await prisma.user.count();
await prisma.$disconnect();

if (users > 0) {
  console.log(`[seed] ${users} user(s) already present — skipping seed.`);
  process.exit(0);
}

console.log('[seed] empty database detected — seeding demo data.');
await import('./seed.js');
