import { Server } from 'socket.io';
import { config } from './config.js';
import { prisma } from './db.js';
import { verifyToken } from './middleware/auth.js';

/**
 * Real-time layer.
 *
 * Every authenticated socket joins exactly one room: `user:<id>`. All
 * notification traffic is emitted to that room, so a payload can only ever
 * reach the recipient's own tabs — there is no global broadcast anywhere in
 * this codebase.
 */

let io = null;

export const userRoom = (userId) => `user:${userId}`;

export function initRealtime(httpServer) {
  io = new Server(httpServer, {
    cors: { origin: config.corsOrigins, credentials: true },
  });

  // Handshake auth: the JWT is verified before the connection is accepted.
  io.use(async (socket, next) => {
    const token = socket.handshake.auth?.token ?? socket.handshake.query?.token;
    if (!token) return next(new Error('Missing auth token'));

    try {
      const payload = verifyToken(token);
      const user = await prisma.user.findUnique({
        where: { id: payload.sub },
        select: { id: true, name: true, role: true },
      });
      if (!user) return next(new Error('User no longer exists'));
      socket.data.user = user;
      return next();
    } catch {
      return next(new Error('Invalid or expired token'));
    }
  });

  io.on('connection', (socket) => {
    const { user } = socket.data;
    socket.join(userRoom(user.id));
    socket.emit('connected', { userId: user.id, socketId: socket.id });
    console.log(`[socket] ${user.name} connected (${socket.id})`);

    socket.on('disconnect', (reason) => {
      console.log(`[socket] ${user.name} disconnected (${reason})`);
    });
  });

  return io;
}

/** Emits an event to a single user's room. Safe to call before init (no-op). */
export function emitToUser(userId, event, payload) {
  if (!io) return false;
  io.to(userRoom(userId)).emit(event, payload);
  return true;
}

/** Number of live sockets for a user — surfaced in the demo/debug endpoint. */
export async function connectedSocketCount(userId) {
  if (!io) return 0;
  const sockets = await io.in(userRoom(userId)).fetchSockets();
  return sockets.length;
}
