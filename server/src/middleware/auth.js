import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { prisma } from '../db.js';
import { asyncHandler, forbidden, unauthorized } from '../lib/errors.js';

export const signToken = (user) =>
  jwt.sign({ sub: user.id, role: user.role }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn,
  });

/** Verifies a JWT and returns its payload, or throws. Shared with Socket.IO. */
export const verifyToken = (token) => jwt.verify(token, config.jwtSecret);

const readBearer = (req) => {
  const header = req.headers.authorization ?? '';
  return header.startsWith('Bearer ') ? header.slice(7).trim() : null;
};

/** Populates req.user from the Authorization header. */
export const requireAuth = asyncHandler(async (req, _res, next) => {
  const token = readBearer(req);
  if (!token) throw unauthorized('Missing bearer token');

  let payload;
  try {
    payload = verifyToken(token);
  } catch {
    throw unauthorized('Invalid or expired token');
  }

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: { id: true, email: true, name: true, role: true, title: true },
  });
  if (!user) throw unauthorized('User no longer exists');

  req.user = user;
  next();
});

/** Only global ADMINs may create records and hand out assignments. */
export const requireAdmin = (req, _res, next) => {
  if (req.user?.role !== 'ADMIN') {
    return next(forbidden('Admin role required for this action'));
  }
  next();
};
