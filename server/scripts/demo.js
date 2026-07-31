/**
 * End-to-end demo + smoke test for the whole notification flow.
 *
 *   node scripts/demo.js            # against http://localhost:4000
 *   API_URL=https://… node scripts/demo.js
 *
 * It walks the exact demo flow from the brief and asserts the two properties
 * that matter: the assignee gets the notification live, and nobody else does.
 * Exits non-zero if any step fails.
 */
import { io } from 'socket.io-client';

const API = process.env.API_URL ?? 'http://localhost:4000';
const PASSWORD = 'password123';
const ADMIN = 'admin@livecrm.test';
const ASSIGNEE = 'daniel@livecrm.test';
const BYSTANDER = 'mei@livecrm.test';

let failures = 0;
const ok = (msg) => console.log(`  \x1b[32m✓\x1b[0m ${msg}`);
const fail = (msg) => {
  failures += 1;
  console.log(`  \x1b[31m✗ ${msg}\x1b[0m`);
};
const check = (condition, msg) => (condition ? ok(msg) : fail(msg));
const step = (n, msg) => console.log(`\n\x1b[1m${n}. ${msg}\x1b[0m`);

async function api(path, { token, method = 'GET', body } = {}) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const text = await res.text();
  const json = text ? JSON.parse(text) : null;
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${text}`);
  return json;
}

const login = async (email) => {
  const { token, user } = await api('/api/auth/login', {
    method: 'POST',
    body: { email, password: PASSWORD },
  });
  return { token, user };
};

/** Opens a socket and records every notification:new it receives. */
function listen(token, label) {
  const socket = io(API, { auth: { token }, transports: ['websocket'] });
  const received = [];
  socket.on('notification:new', (payload) => {
    received.push(payload);
    console.log(`     \x1b[2m[socket:${label}] ${payload.notification.title}\x1b[0m`);
  });
  return new Promise((resolve, reject) => {
    socket.on('connected', () => resolve({ socket, received }));
    socket.on('connect_error', reject);
    setTimeout(() => reject(new Error(`${label} socket did not connect`)), 5000);
  });
}

const waitFor = async (predicate, timeoutMs = 8000) => {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return true;
    await new Promise((r) => setTimeout(r, 100));
  }
  return false;
};

async function main() {
  console.log(`\n\x1b[1mLive CRM — end-to-end notification demo\x1b[0m\n   target: ${API}`);

  step(1, 'Sign in as admin, assignee and a bystander');
  const admin = await login(ADMIN);
  const assignee = await login(ASSIGNEE);
  const bystander = await login(BYSTANDER);
  check(admin.user.role === 'ADMIN', `admin logged in (${admin.user.name})`);
  ok(`assignee logged in (${assignee.user.name})`);
  ok(`bystander logged in (${bystander.user.name})`);

  step(2, 'Open live sockets for the assignee and the bystander');
  const assigneeSocket = await listen(assignee.token, assignee.user.name);
  const bystanderSocket = await listen(bystander.token, bystander.user.name);
  ok('both sockets connected and joined their own private rooms');

  step(3, 'Admin creates a company');
  const suffix = Date.now().toString().slice(-5);
  const { company } = await api('/api/companies', {
    token: admin.token,
    method: 'POST',
    body: {
      name: `Acme Corp ${suffix}`,
      domain: 'acme.com',
      industry: 'Manufacturing',
      status: 'PROSPECT',
      annualValue: 120000,
    },
  });
  ok(`created "${company.name}"`);

  step(4, 'Admin assigns the company to the assignee as OWNER');
  const before = assigneeSocket.received.length;
  await api('/api/assignments', {
    token: admin.token,
    method: 'POST',
    body: { userId: assignee.user.id, entityType: 'COMPANY', entityId: company.id, role: 'OWNER' },
  });
  ok('assignment created (notification job enqueued in the same transaction)');

  step(5, 'Assignee receives the notification live');
  const delivered = await waitFor(() => assigneeSocket.received.length > before);
  check(delivered, 'assignee received notification:new over the socket');
  const event = assigneeSocket.received.at(-1);
  check(
    event?.notification?.title === `You have been assigned to ${company.name}`,
    `title reads "You have been assigned to ${company.name}"`,
  );
  check(event?.unreadCount >= 1, `unread count pushed with the event (${event?.unreadCount})`);

  step(6, 'The bystander receives nothing');
  const leaked = bystanderSocket.received.some((p) => p.notification.entityId === company.id);
  check(!leaked, 'no cross-user leakage — bystander socket saw nothing for this company');

  step(7, 'Notification is persisted and visible in the assignee\'s list');
  const list = await api('/api/notifications?status=unread', { token: assignee.token });
  const stored = list.items.find((n) => n.entityId === company.id);
  check(Boolean(stored), 'notification found in GET /api/notifications?status=unread');
  check(stored?.readAt === null, 'stored as unread');

  step(8, 'Assignee marks it as read');
  const marked = await api(`/api/notifications/${stored.id}/read`, {
    token: assignee.token,
    method: 'PATCH',
  });
  check(marked.updated === 1, 'PATCH /:id/read updated the row');
  const after = await api('/api/notifications?status=unread', { token: assignee.token });
  check(
    !after.items.some((n) => n.id === stored.id),
    'notification no longer appears in the unread list',
  );

  step(9, 'A background job creates another notification');
  const bgBefore = assigneeSocket.received.length;
  await api('/api/jobs/digest', {
    token: admin.token,
    method: 'POST',
    body: { userId: assignee.user.id },
  });
  const bgDelivered = await waitFor(() => assigneeSocket.received.length > bgBefore);
  check(bgDelivered, 'worker processed DAILY_DIGEST and pushed it live');
  check(
    assigneeSocket.received.at(-1)?.notification?.type === 'DIGEST',
    'background notification is typed DIGEST (actor is null = system-generated)',
  );

  step(10, 'Queue state is inspectable');
  const jobs = await api('/api/jobs', { token: admin.token });
  check(Object.keys(jobs.counts).length > 0, `job counts: ${JSON.stringify(jobs.counts)}`);
  check(!jobs.counts.FAILED, 'no failed jobs');

  step(11, 'Authorisation is enforced');
  let forbidden = false;
  try {
    await api('/api/assignments', {
      token: assignee.token,
      method: 'POST',
      body: { userId: bystander.user.id, entityType: 'COMPANY', entityId: company.id, role: 'VIEWER' },
    });
  } catch (error) {
    forbidden = error.message.includes('403');
  }
  check(forbidden, 'a MEMBER cannot create assignments (403)');

  assigneeSocket.socket.close();
  bystanderSocket.socket.close();

  console.log(
    failures === 0
      ? '\n\x1b[32m\x1b[1mAll checks passed.\x1b[0m\n'
      : `\n\x1b[31m\x1b[1m${failures} check(s) failed.\x1b[0m\n`,
  );
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error('\n\x1b[31mDemo aborted:\x1b[0m', error.message);
  process.exit(1);
});
