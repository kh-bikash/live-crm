# Live CRM — CRM with a live notification system

A small CRM where an admin manages **companies** and **contacts**, assigns them to
teammates with a **role**, and the assigned user receives an **instant notification** —
persisted in the database so it survives refreshes, reconnects and server restarts.

Built for the *Live CRM Notification System* internship assignment.

**Runs locally with three commands. No Docker, no Redis, no cloud database required.**

```bash
npm install && npm run setup
npm run dev
# → open http://localhost:5173
```

---

## Table of contents

1. [What this does](#1-what-this-does)
2. [Requirements checklist](#2-requirements-checklist)
3. [Run it locally — step by step](#3-run-it-locally--step-by-step)
4. [Test live notifications — step by step](#4-test-live-notifications--step-by-step)
5. [One-command automated verification](#5-one-command-automated-verification)
6. [Architecture](#6-architecture)
7. [Database design](#7-database-design)
8. [How live notifications work](#8-how-live-notifications-work)
9. [Background process](#9-background-process)
10. [API reference](#10-api-reference)
11. [Assumptions and trade-offs](#11-assumptions-and-trade-offs)
12. [Deployment](#12-deployment)
13. [Troubleshooting](#13-troubleshooting)
14. [Project layout](#14-project-layout)

---

## 1. What this does

| | |
| --- | --- |
| **Manage companies** | Create, list, filter, view. Status, industry, annual value, notes. |
| **Manage contacts** | Create, list, filter, view. Each contact can belong to a company. |
| **Role-based assignments** | Assign any user to a company *or* a contact as `OWNER`, `ACCOUNT_MANAGER`, `COLLABORATOR` or `VIEWER`. |
| **Live notifications** | The assigned user sees a toast + bell badge within ~1 second, no refresh. |
| **Stored notifications** | Every notification is a database row. Unread list, mark-as-read, full history page. |
| **Correct-user delivery** | Delivered to a private per-user socket room. Other users receive nothing. |
| **Background process** | A durable job queue plus a scheduled sweep create notifications on their own. |

**Stack:** Node + Express + Socket.IO + Prisma + SQLite (backend) · React + Vite + Tailwind (frontend) · JWT auth.

---

## 2. Requirements checklist

Every requirement from the brief, and exactly where it lives in the code.

| Requirement | Status | Where |
| --- | --- | --- |
| Companies can be created and managed | Done | [`routes/companies.js`](server/src/routes/companies.js) · UI: [`pages/Companies.jsx`](web/src/pages/Companies.jsx) |
| Contacts can be created and managed | Done | [`routes/contacts.js`](server/src/routes/contacts.js) · UI: [`pages/Contacts.jsx`](web/src/pages/Contacts.jsx) |
| Contacts can be related to companies | Done | `Contact.companyId` → `Company` in [`schema.prisma`](server/prisma/schema.prisma) |
| Users assigned to companies/contacts **with a role** | Done | `Assignment` model · [`routes/assignments.js`](server/src/routes/assignments.js) |
| Admin assigns → assigned user gets a **live** notification | Done | [`realtime.js`](server/src/realtime.js) · [`queue/handlers.js`](server/src/queue/handlers.js) |
| Notifications **stored** in the database | Done | `Notification` model · written *before* the socket emit |
| Users can see **unread** notifications | Done | `GET /api/notifications?status=unread` · bell badge + Unread filter |
| Users can **mark as read** | Done | `PATCH /api/notifications/:id/read` · `POST /api/notifications/read-all` |
| A **background process** creates notifications | Done | [`queue/worker.js`](server/src/queue/worker.js) + [`jobs/scheduler.js`](server/src/jobs/scheduler.js) |
| ❌ Do **not** broadcast to all users | Respected | Zero `io.emit` in the codebase — only `emitToUser()` → room `user:<id>` |
| ❌ Do **not** keep notifications only in memory | Respected | Persisted first; the socket is an accelerator, not the source of truth |
| ❌ Do **not** hardcode the whole flow | Respected | Generic CRUD + a generic queue; any user/record/role combination works |
| Database setup / migrations | Done | `npm run setup` runs `prisma db push` |
| Seed data | Done | [`prisma/seed.js`](server/prisma/seed.js) — 4 users, 5 companies, 6 contacts, 5 assignments |
| README with setup + test steps | Done | This file, sections 3 and 4 |
| Assumptions and architecture | Done | Sections 6 and 11 |
| Live deployed URL | **Not deployed** | Reason + full deploy config in [section 12](#12-deployment) |

---

## 3. Run it locally — step by step

### Prerequisites

- **Node.js 20 or newer** (developed on Node 24). Check with `node -v`.
- **npm** (ships with Node). Check with `npm -v`.
- That's it. No database server, no Docker, no Redis.

### Step 1 — Get the code

```bash
git clone https://github.com/kh-bikash/live-crm.git
cd live-crm
```

### Step 2 — Create the server environment file

**macOS / Linux:**
```bash
cp server/.env.example server/.env
```

**Windows (PowerShell):**
```powershell
Copy-Item server\.env.example server\.env
```

The defaults work as-is for local development — no editing needed.

### Step 3 — Install everything and set up the database

```bash
npm install
npm run setup
```

`npm run setup` does three things:
1. installs the backend dependencies (`server/`),
2. installs the frontend dependencies (`web/`),
3. creates the SQLite database from the Prisma schema and **seeds the demo data**.

You should see this at the end:

```
Seeded 4 users, 5 companies, 6 contacts, 5 assignments.

Sign in with any of these — password: password123
  ADMIN  admin@livecrm.test  (Ava Reyes)
  MEMBER daniel@livecrm.test  (Daniel Okafor)
  MEMBER mei@livecrm.test  (Mei Tanaka)
  MEMBER sofia@livecrm.test  (Sofia Marchetti)
```

### Step 4 — Start the app

```bash
npm run dev
```

This starts both processes together:

```
[api] [api]  http://localhost:4000
[api] [ws]   socket.io ready
[api] [worker] polling every 1000ms
[api] [scheduler] sweeping every 120000ms
[web]   ➜  Local:   http://localhost:5173/
```

### Step 5 — Open the app and sign in

Go to **http://localhost:5173**

| Email | Password | Role | Can do |
| --- | --- | --- | --- |
| `admin@livecrm.test` | `password123` | **Admin** | Create records, assign/unassign, see everything, view the job queue |
| `daniel@livecrm.test` | `password123` | Member | See and work only their assigned records |
| `mei@livecrm.test` | `password123` | Member | Same |
| `sofia@livecrm.test` | `password123` | Member | Same |

The login page has one-click buttons for each account, so you don't need to type them.

> **Now go to [section 4](#4-test-live-notifications--step-by-step) to test the live notification flow.**

### Other useful commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Start API (:4000) and web (:5173) together |
| `npm run dev:server` | Start the API only |
| `npm run dev:web` | Start the frontend only |
| `npm run db:reset` | Wipe and re-seed the database |
| `npm run build` | Production build of the frontend |
| `node server/scripts/demo.js` | Automated end-to-end test of the whole flow ([section 5](#5-one-command-automated-verification)) |

---

## 4. Test live notifications — step by step

This is the demo flow from the brief. **You need two browser windows signed in as two
different users at the same time.**

### Setup: open two sessions

The auth token lives in `localStorage`, so two normal tabs share one session. Use:

- **Window A** — a normal browser window → sign in as **`admin@livecrm.test`**
- **Window B** — an **incognito / private** window → sign in as **`daniel@livecrm.test`**

Put them side by side so you can watch both at once.

*(Two different browsers — e.g. Chrome + Firefox — work equally well.)*

Confirm both are live: each window's header shows a green dot labelled **Live** in the
top-right. That means the websocket is connected.

---

### Step 1 — Admin creates a company

**In Window A (admin):**

1. Click **Companies** in the left sidebar.
2. Click **+ New company**.
3. Enter the name **`Acme Corp`**. (Domain, industry, status and value are optional.)
4. Click **Create company**.

`Acme Corp` now appears in the table with **Unassigned** in the *Assigned team* column.

---

### Step 2 — Admin assigns it to a user with a role

**In Window A (admin):**

1. Click **Acme Corp** in the table to open its detail page.
2. On the right you'll see the **Assigned team** panel.
3. In **Assign to**, select **Daniel Okafor**.
4. In **Role**, select **Owner**.
5. Click **Assign**.

---

### Step 3 — The assigned user receives a LIVE notification ⚡

**Look at Window B (Daniel) — do not refresh it.**

Within about one second you will see:

- A **toast appears in the bottom-right corner**:
  > **You have been assigned to Acme Corp**
  > Ava Reyes assigned you to Acme Corp as Owner.
- The **bell icon** in the top-right gains a **blue unread badge**.
- The **Notifications** item in the sidebar shows an unread count.

This is the core requirement: the notification arrived with **no page refresh and no polling**.

> **Verify other users do NOT receive it.** Open a third window (another private window
> or a second browser), sign in as **`mei@livecrm.test`**, and repeat step 2 with a
> different company. Mei receives a notification only when *she* is the assignee —
> Daniel's notifications never reach her. Notifications go to a private per-user socket
> room; nothing is ever broadcast.

---

### Step 4 — The notification is visible in the notification list

**In Window B (Daniel):**

1. Click the **bell icon** in the top-right → the dropdown shows the notification,
   highlighted as unread with a coloured dot.
2. Click **Notifications** in the sidebar for the full page, with **All / Unread / Read** filters.
3. Click **My book** in the sidebar → **Acme Corp** is now listed as a record he owns.

**Proof it is stored in the database, not just in memory:**
**press F5 to reload the page.** The notification is still there, still unread. You can
also stop the server (`Ctrl+C`), restart it with `npm run dev`, and reload — it persists.

---

### Step 5 — The user marks the notification as read

**In Window B (Daniel):**

1. On the **Notifications** page, hover the notification and click **Mark read**
   *(or click the bell and use **Mark all read**)*.
2. The unread badge clears and the row loses its highlight.
3. Switch to the **Read** filter — the notification is there.
4. Reload the page — it is still marked read.

*Clicking a notification also marks it read and navigates you to the record it refers to.*

---

### Step 6 — A background process creates another notification

There are **two** background flows. Both are real background work — no shortcuts.

#### 6a. On demand (instant, for the demo)

**In Window A (admin):**

1. Click **Background jobs** in the sidebar (admin-only).
2. Under *Trigger a background flow*, select **Daniel Okafor**.
3. Click **Queue digest job**.

**Look at Window B** — a second notification arrives live:

> **Your portfolio summary**
> You are assigned to 1 company and 0 contacts.

Note the author line reads **System**, not a person's name — it was created by the
background worker (`actorId = null`), not by a user action.

Back in Window A, the **Recent jobs** table now shows a `Daily Digest` job that moved
`PENDING → PROCESSING → DONE`, with its payload and attempt count.

#### 6b. Automatic (no clicking at all)

**Wait ~60 seconds after step 2** without touching anything.

A third notification arrives in Window B on its own:

> **Follow up on Acme Corp**
> You are the Owner for Acme Corp. Log an update or schedule the next touchpoint.

When the assignment was created, it automatically queued a **delayed follow-up job**.
Sixty seconds later the worker picked it up and delivered it. Nobody triggered this.

*(The delay is 60s so it's watchable in a demo. Production would use hours or days —
configure with `FOLLOW_UP_DELAY_MS` in `server/.env`.)*

There is also a **scheduled sweep** that runs every 2 minutes looking for assignments
that have gone quiet. Click **Run follow-up sweep** on the Background jobs page to run
it immediately instead of waiting.

---

### Quick recap of what you just proved

| Demo requirement | Where |
| --- | --- |
| 1. Admin creates or selects a company/contact | Step 1 |
| 2. Admin assigns it to a user with a role | Step 2 |
| 3. The assigned user receives a live notification | Step 3 |
| 4. The notification is visible in the notification list | Step 4 |
| 5. The user can mark the notification as read | Step 5 |
| 6. A background process creates another notification | Step 6 |
| Other users do **not** receive it | Step 3, callout |
| Notifications are **not** in-memory only | Step 4, reload test |

---

## 5. One-command automated verification

Don't want to click through it? With the app running, open a **second terminal**:

```bash
node server/scripts/demo.js
```

It signs in as three users, opens two real websockets, and asserts every requirement —
including the negative one. It exits non-zero if anything fails, so it doubles as a smoke test.

```
Live CRM — end-to-end notification demo
   target: http://localhost:4000

1. Sign in as admin, assignee and a bystander
  ✓ admin logged in (Ava Reyes)
  ✓ assignee logged in (Daniel Okafor)
  ✓ bystander logged in (Mei Tanaka)

2. Open live sockets for the assignee and the bystander
  ✓ both sockets connected and joined their own private rooms

3. Admin creates a company
  ✓ created "Acme Corp 54684"

4. Admin assigns the company to the assignee as OWNER
  ✓ assignment created (notification job enqueued in the same transaction)

5. Assignee receives the notification live
     [socket:Daniel Okafor] You have been assigned to Acme Corp 54684
  ✓ assignee received notification:new over the socket
  ✓ title reads "You have been assigned to Acme Corp 54684"
  ✓ unread count pushed with the event (2)

6. The bystander receives nothing
  ✓ no cross-user leakage — bystander socket saw nothing for this company

7. Notification is persisted and visible in the assignee's list
  ✓ notification found in GET /api/notifications?status=unread
  ✓ stored as unread

8. Assignee marks it as read
  ✓ PATCH /:id/read updated the row
  ✓ notification no longer appears in the unread list

9. A background job creates another notification
     [socket:Daniel Okafor] Your portfolio summary
  ✓ worker processed DAILY_DIGEST and pushed it live
  ✓ background notification is typed DIGEST (actor is null = system-generated)

10. Queue state is inspectable
  ✓ job counts: {"DONE":2,"PENDING":1}
  ✓ no failed jobs

11. Authorisation is enforced
  ✓ a MEMBER cannot create assignments (403)

All checks passed.
```

Point it at any deployment:

```bash
API_URL=https://your-deployment.example.com node server/scripts/demo.js
```

---

## 6. Architecture

```
                 ┌──────────────────────────── browser ────────────────────────────┐
                 │  React SPA (Vite)                                               │
                 │    REST  ──────────────► fetch + JWT bearer                     │
                 │    live  ◄────────────── socket.io client (same JWT)            │
                 └───────────────┬─────────────────────────────┬───────────────────┘
                                 │                             │
                        ┌────────▼─────────┐         ┌─────────▼──────────┐
                        │  Express REST    │         │  Socket.IO server  │
                        │  /api/*          │         │  room: user:<id>   │
                        └────────┬─────────┘         └─────────▲──────────┘
                                 │                             │ emitToUser()
             ┌───────────────────▼────────────────┐            │
             │  Assignment write (ONE transaction)│            │
             │    1. INSERT assignment            │            │
             │    2. INSERT job  ← same tx        │            │
             └───────────────────┬────────────────┘            │
                                 │                             │
                        ┌────────▼──────────┐        ┌─────────┴──────────┐
                        │  Job table        │───────►│  Worker (polling)  │
                        │  (durable queue)  │        │  handler → notify  │
                        └────────▲──────────┘        └─────────┬──────────┘
                                 │                             │
                        ┌────────┴──────────┐        ┌─────────▼──────────┐
                        │  Scheduler sweep  │        │  Notification row  │
                        │  (stale accounts) │        │  (persisted FIRST) │
                        └───────────────────┘        └────────────────────┘
```

**The flow when an admin clicks Assign:**

1. `POST /api/assignments` validates the request and checks the caller is an admin.
2. In **one transaction**: insert the `Assignment` row **and** insert a `Job` row.
3. Respond `201` to the admin immediately, and nudge the worker.
4. The worker claims the job, builds the message, and **writes the `Notification` row**.
5. Only then does it emit `notification:new` to the room `user:<assigneeId>`.
6. The assignee's browser shows a toast and increments the bell badge.

**Why each technology:**

| Layer | Choice | Why |
| --- | --- | --- |
| API | Express 4 | Small, boring, readable. |
| Real-time | Socket.IO | Rooms give per-user delivery for free, and it falls back to long-polling behind proxies that block websockets. |
| Database | SQLite via Prisma | Reviewer runs `npm run setup` and it works — no container, no connection string. Prisma keeps the schema declarative and readable. |
| Queue | A `Job` table + polling worker | Durable and transactional without adding Redis. See [section 9](#9-background-process). |
| Frontend | React + Vite + Tailwind + React Router | Fast dev loop; Tailwind keeps the UI restrained and consistent. |
| Auth | JWT (HS256) + bcrypt | One token works for both REST and the websocket handshake. |

---

## 7. Database design

Six tables. Fully commented in [`server/prisma/schema.prisma`](server/prisma/schema.prisma).

```
                 ┌──────────────┐
                 │     User     │
                 │  id, email   │
                 │  name, role  │  role = ADMIN | MEMBER
                 └───┬──────┬───┘
                     │      │
        ┌────────────┘      └─────────────┐
        │ 1:N                         1:N │
┌───────▼────────┐              ┌─────────▼──────────┐
│  Notification  │              │    Assignment      │
│  userId  ◄─────┼── recipient  │  userId            │
│  actorId       │              │  role              │  OWNER | ACCOUNT_MANAGER
│  title, body   │              │  entityType        │  COLLABORATOR | VIEWER
│  entityType/Id │              │  companyId  ──┐    │
│  link          │              │  contactId ─┐ │    │
│  readAt        │              │  assignedById│ │   │
└────────────────┘              └──────────────┼─┼───┘
                                               │ │
                            ┌──────────────────┘ │
                    ┌───────▼────────┐           │
                    │    Company     │◄──────────┘ (exactly one of the two is set)
                    │  name, domain  │
                    │  industry      │
                    │  status, value │
                    └───────┬────────┘
                            │ 1:N (nullable)
                    ┌───────▼────────┐
                    │    Contact     │
                    │  firstName     │
                    │  lastName      │
                    │  email, phone  │
                    │  companyId     │
                    └────────────────┘

        ┌─────────────────────────────────────┐
        │   Job  (standalone durable queue)   │
        │   type, payload, status, runAt,     │
        │   attempts, maxAttempts, lastError  │
        └─────────────────────────────────────┘
```

### Table by table

**`User`** — `role` is the *global* role: `ADMIN` or `MEMBER`. It controls who can create
records and hand out assignments. Per-record permissions come from `Assignment`, kept
separate so a richer permission model has somewhere to grow.

**`Company`** — the account. Has many contacts and many assignments.

**`Contact`** — a person. `companyId` is **nullable**, so a contact can exist without a
company. Deleting a company sets it to `NULL` rather than deleting the person.

**`Assignment`** — the join between a user and a record, carrying a role.

Modelled as **one table with two nullable foreign keys** (`companyId`, `contactId`) plus an
`entityType` discriminator, rather than two separate `CompanyAssignment` /
`ContactAssignment` tables:

- **For it:** "everything assigned to me" — the hot query for this product — is a single
  indexed read on `userId`. Notification and permission logic is written once, not twice.
- **Against it:** the database cannot enforce "exactly one FK is set". That invariant is
  enforced in the service layer. This is the honest trade-off of the design.
- `@@unique([userId, companyId])` and `@@unique([userId, contactId])` mean a user holds at
  most **one role per record**. Re-assigning someone **updates** their role and notifies
  them of the change, instead of erroring or creating a duplicate.

**`Notification`** — one row per recipient. Deliberately **denormalised**: `title`, `body`
and `link` are written at creation time rather than derived on read. The list renders from
a single query, and history stays truthful even after the underlying record is renamed or
deleted. Indexed on `[userId, readAt]` for the unread badge and `[userId, createdAt]` for
the list. `readAt` is `NULL` for unread, a timestamp once read.

**`Job`** — the durable queue. Explained in [section 9](#9-background-process).

---

## 8. How live notifications work

### Persist first, then push

[`createNotification()`](server/src/services/notifications.js) **always writes the database
row before emitting**. The socket is an accelerator, not the source of truth. If the
recipient is offline, has the tab closed, or the server restarted mid-flight, the
notification is waiting for them in `GET /api/notifications`.

### Delivery is per-user, never broadcast

On connect, Socket.IO verifies the JWT **in the handshake** — an unauthenticated socket is
rejected before the connection is accepted. The socket then joins exactly one room:
`user:<userId>` ([`server/src/realtime.js`](server/src/realtime.js)).

Every emit goes through `emitToUser(userId, event, payload)`, which targets that room.

> **There is no `io.emit` anywhere in this codebase.** A notification is not sent to
> everyone and filtered on the client — it is never sent to the wrong client in the
> first place.

### Socket events

| Event | Payload | Purpose |
| --- | --- | --- |
| `notification:new` | `{ notification, unreadCount }` | A new notification for this user |
| `notification:read` | `{ id, unreadCount }` | Keeps the user's **other tabs** in sync |
| `notification:read-all` | `{ unreadCount: 0 }` | Same, for mark-all-read |

### Read state

Per-notification via the `readAt` timestamp (`NULL` = unread). `PATCH
/api/notifications/:id/read` scopes its update by `userId`, so a user **cannot** mark
someone else's notification read even with a guessed ID.

### Reconnection

Handled by Socket.IO's built-in backoff. The header shows a live **Live / Offline**
indicator, and the client re-fetches the list on mount — anything missed while
disconnected is already in the database.

---

## 9. Background process

Two cooperating pieces: a **durable job queue with a worker**, and a **scheduled sweep**.

### 9a. Transactional outbox → worker

Assigning a user does **not** create the notification inline. It writes the assignment and
a `Job` row **in the same database transaction**:

```js
await prisma.$transaction(async (tx) => {
  const saved = await tx.assignment.create({ ... });
  await enqueue({ type: 'ASSIGNMENT_NOTIFY', payload: { assignmentId: saved.id } }, tx);
});
```

**Why bother, when `await createNotification(...)` on the next line is shorter?**

Because that line can fail *after* the assignment has already committed — and then a user
owns an account that nobody ever told them about. With the outbox, either both rows commit
or neither does, and a worker that crashes mid-job simply picks the job up again on
restart. It is the one place in this app where correctness is worth an extra table.

**The worker** ([`queue/worker.js`](server/src/queue/worker.js)):

- polls for jobs whose `runAt` is due,
- **claims** each one with a conditional `updateMany({ where: { id, status: 'PENDING' } })`
  — a row can only move `PENDING → PROCESSING` once, so two workers can never process the
  same job twice,
- runs the handler, then marks the job `DONE`,
- on failure, **retries with exponential backoff** up to `maxAttempts` (default 5) before
  parking the job as `FAILED` with its error message,
- **requeues jobs stuck in `PROCESSING`** by a crash when it boots.

**Handlers** ([`queue/handlers.js`](server/src/queue/handlers.js)):

| Job type | Creates | Triggered by |
| --- | --- | --- |
| `ASSIGNMENT_NOTIFY` | *"You have been assigned to Acme Corp"* — and chains a delayed follow-up | Assignment created / role changed |
| `ASSIGNMENT_REMOVED` | *"You were removed from Acme Corp"* (payload carries a snapshot — the row is already gone) | Unassign |
| `FOLLOW_UP_REMINDER` | *"Follow up on Acme Corp"* — `actorId` is `null`, i.e. system-generated | Delayed chain + scheduled sweep |
| `DAILY_DIGEST` | *"You are assigned to 3 companies and 2 contacts"* | Admin button / schedulable |

### 9b. Scheduled sweep

[`jobs/scheduler.js`](server/src/jobs/scheduler.js) runs on an interval, finds assignments
that have gone quiet, and enqueues `FOLLOW_UP_REMINDER` jobs for their assignees.

It is **idempotent**: it skips anyone who already got a reminder for that record inside the
cooldown window, and skips records that already have a reminder queued. Running it twice
does not double-notify anybody.

### 9c. Seeing it work

The **Background jobs** page (admin only) shows queue counts by status, the last 25 jobs
with their payloads and attempt counts, and two buttons — *Queue digest job* and *Run
follow-up sweep*. Both **enqueue real jobs processed by the real worker**; neither is a
shortcut around the queue. They exist so the background flow is demonstrable on demand
instead of by waiting for a timer.

### 9d. Running the worker separately

The worker runs **in-process with the API** so the demo is one command. It only talks to
the database, so this runs the identical loop as a standalone process:

```bash
node server/src/worker.js
```

Job claiming is atomic, so running both at once is safe.

---

## 10. API reference

Base URL: `http://localhost:4000`

All routes except `POST /api/auth/login` and `GET /api/meta` require the header
`Authorization: Bearer <token>`.

| Method | Path | Access | Description |
| --- | --- | --- | --- |
| `POST` | `/api/auth/login` | public | `{ email, password }` → `{ token, user }` |
| `GET` | `/api/auth/me` | any | Current user |
| `GET` | `/api/meta` | public | Enum vocabulary (roles, statuses) |
| `GET` | `/api/users` | any | Directory for the assignment picker |
| `GET` | `/api/companies` | any | `?q=&status=&mine=true` — scoped to what you may see |
| `GET` | `/api/companies/:id` | any | Company + its contacts + its assignments |
| `POST` | `/api/companies` | **admin** | Create |
| `PATCH` | `/api/companies/:id` | **admin** | Update |
| `DELETE` | `/api/companies/:id` | **admin** | Delete |
| `GET` | `/api/contacts` | any | `?q=&companyId=&mine=true` |
| `GET` | `/api/contacts/:id` | any | Contact + company + assignments |
| `POST` | `/api/contacts` | **admin** | Create |
| `PATCH` | `/api/contacts/:id` | **admin** | Update |
| `DELETE` | `/api/contacts/:id` | **admin** | Delete |
| `GET` | `/api/assignments/mine` | any | Everything assigned to you |
| `GET` | `/api/assignments` | any | `?entityType=&entityId=&userId=` |
| `POST` | `/api/assignments` | **admin** | `{ userId, entityType, entityId, role }` → **assigns and queues the notification** |
| `DELETE` | `/api/assignments/:id` | **admin** | Unassign + notify |
| `GET` | `/api/notifications` | own only | `?status=all\|unread\|read&limit=&cursor=` |
| `GET` | `/api/notifications/unread-count` | own only | `{ unreadCount }` |
| `PATCH` | `/api/notifications/:id/read` | own only | Mark one as read |
| `POST` | `/api/notifications/read-all` | own only | Mark all as read |
| `GET` | `/api/jobs` | **admin** | Queue inspector |
| `POST` | `/api/jobs/digest` | **admin** | Enqueue a `DAILY_DIGEST` job |
| `POST` | `/api/jobs/sweep` | **admin** | Run the scheduled sweep immediately |
| `GET` | `/api/realtime/status` | any | How many live sockets you currently have |
| `GET` | `/health` | public | Liveness probe |

### Full curl walkthrough

Requires [`jq`](https://jqlang.github.io/jq/). Run with the app started.

```bash
# 1. Sign in as the admin and capture the token
TOKEN=$(curl -s localhost:4000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@livecrm.test","password":"password123"}' | jq -r .token)

# 2. Create a company
COMPANY=$(curl -s localhost:4000/api/companies \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"name":"Acme Corp","domain":"acme.com","status":"PROSPECT"}' | jq -r .company.id)

# 3. Find the user to assign it to
USER=$(curl -s localhost:4000/api/users -H "Authorization: Bearer $TOKEN" \
  | jq -r '.items[] | select(.email=="daniel@livecrm.test") | .id')

# 4. Assign — THIS is the call that triggers the live notification
curl -s localhost:4000/api/assignments \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d "{\"userId\":\"$USER\",\"entityType\":\"COMPANY\",\"entityId\":\"$COMPANY\",\"role\":\"OWNER\"}" | jq

# 5. Read it back as the assignee
DTOKEN=$(curl -s localhost:4000/api/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"daniel@livecrm.test","password":"password123"}' | jq -r .token)

NOTIF=$(curl -s "localhost:4000/api/notifications?status=unread" \
  -H "Authorization: Bearer $DTOKEN" | jq -r '.items[0].id')

curl -s "localhost:4000/api/notifications?status=unread" -H "Authorization: Bearer $DTOKEN" | jq

# 6. Mark it as read
curl -s -X PATCH "localhost:4000/api/notifications/$NOTIF/read" \
  -H "Authorization: Bearer $DTOKEN" | jq

# 7. Trigger the background job flow
curl -s localhost:4000/api/jobs/digest \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d "{\"userId\":\"$USER\"}" | jq

# 8. Inspect the queue
curl -s localhost:4000/api/jobs -H "Authorization: Bearer $TOKEN" | jq .counts
```

### Error format

Consistent across every endpoint:

```json
{ "error": "Validation failed", "details": [{ "field": "name", "message": "Name is required" }] }
```

`400` validation · `401` not authenticated · `403` not permitted · `404` not found · `409` conflict.

---

## 11. Assumptions and trade-offs

### Assumptions I made

1. **Two global roles are enough.** `ADMIN` creates records and hands out assignments;
   `MEMBER` works the records they are given. Real CRMs have team hierarchies and sharing
   rules — the brief needs "an admin assigns to a user", so that is what is modelled, with
   the per-record role kept separate so a richer model has somewhere to grow.
2. **Members only see what they are assigned to** (plus contacts at their companies). The
   brief did not require record-level visibility, but a CRM without it feels wrong, and it
   makes the "correct user" requirement visible in the product rather than only in a socket event.
3. **Assignment is the notification trigger.** Editing a company does not notify anyone.
   Assign, role-change and unassign do.
4. **Re-assigning updates the role** rather than erroring, and notifies the user about the
   change. Assigning the *exact same* role again is a deliberate no-op that notifies nobody
   — otherwise a double-click spams the assignee.
5. **The follow-up delay is 60 seconds** so it is watchable in a demo. Production would be
   hours or days (`FOLLOW_UP_DELAY_MS`).
6. **Notification copy is denormalised** at creation time. A notification is a record of
   what was true when it fired, not a live view of the entity.
7. **Seeded passwords are shared and weak** (`password123`). This is a demo fixture, not a
   credential model.

### Trade-offs I would revisit at scale

| Decision | Why it's right here | What I'd change in production |
| --- | --- | --- |
| **SQLite** | Zero setup for the reviewer; no app code depends on it | Postgres — a one-line provider change (see below). SQLite serialises writes and would bottleneck under real concurrency. |
| **Polling worker (1s)** | Durable and dependency-free. Assignment writes also nudge the worker, so delivery is immediate rather than poll-latency-bound | BullMQ/Redis, or Postgres `LISTEN/NOTIFY`, for push-based dispatch and higher throughput |
| **Single Socket.IO process** | Rooms are in-process and correct for one node | `@socket.io/redis-adapter` so rooms span instances — the only change needed to run multiple API pods |
| **Polymorphic `Assignment`** | One indexed query for "my book"; notification logic written once | Keep it, but add a DB-level `CHECK` constraint once on Postgres |
| **JWT in `localStorage`** | Simple, and works for the websocket handshake without cookie/CORS plumbing | httpOnly refresh cookie + short-lived access token; `localStorage` is readable by XSS |
| **Notifications fetched in full (50)** | Fine at demo volume; the API already returns a cursor | Wire cursor pagination into the UI, and archive rows older than N months |
| **No unit tests** | The time went into the end-to-end script, which covers the flows that actually matter here | Vitest around the queue (claim/retry semantics) and the access-scope helpers |

**Explicitly out of scope:** sign-up, password reset, email/push delivery channels,
notification preferences, activity timeline, deal/pipeline objects, audit log, i18n.

### Switching to Postgres

1. `server/prisma/schema.prisma` → `provider = "postgresql"`
2. `DATABASE_URL="postgresql://user:pass@host:5432/livecrm"`
3. `npx prisma db push && npm run db:seed`

No application code changes — the `String` enum columns and JSON-string job payload work
as-is, and can be tightened to native enums / `Json` afterwards.

---

## 12. Deployment

### Why there is no live URL

I have **not** deployed a public instance. I did not have a cloud account or deploy
credentials available for this project, and I would rather not stand one up under an
account that isn't mine.

Everything needed to deploy in a few minutes is committed:

- a working **`Dockerfile`** (single image: SPA + API + worker),
- a **`render.yaml`** blueprint with a persistent disk,
- a boot-time seed guard so redeploys never wipe existing data,
- **`node server/scripts/demo.js`** with `API_URL=…`, which verifies any deployment
  end-to-end in about ten seconds.

Local setup is three commands ([section 3](#3-run-it-locally--step-by-step)).

### Single-origin design

The API serves the built SPA when `web/dist` exists, so the whole product deploys as
**one service on one origin** — no CORS configuration, and the websocket shares the host.

### Option A — Docker (anywhere)

```bash
docker build -t live-crm .
docker run -p 4000:4000 -v live-crm-data:/data \
  -e JWT_SECRET=$(openssl rand -hex 32) live-crm
# → http://localhost:4000
```

### Option B — Render (blueprint included)

1. Push this repo to GitHub.
2. Render dashboard → **New → Blueprint** → select the repo.
3. Render reads [`render.yaml`](render.yaml) and provisions the service, a 1 GB disk for
   SQLite at `/data`, a generated `JWT_SECRET`, and a `/health` check.
4. First boot runs `prisma db push` and seeds demo data **only if the database is empty**.

Fly.io, Railway or any VPS work the same way. Two requirements:

- a **persistent volume** for the SQLite file, and
- a platform that **does not terminate websockets**. Render, Fly and Railway all support
  them; serverless function platforms (Vercel/Netlify functions) do not — which is why the
  frontend is not split off to one.

### Option C — Split deployment (frontend and API on different hosts)

1. Deploy the API; set `CORS_ORIGIN` to the frontend's origin.
2. Build the frontend with `VITE_API_URL=https://your-api.example.com`.

### Environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | `file:./dev.db` | Prisma connection string |
| `PORT` | `4000` | API port |
| `JWT_SECRET` | dev fallback | **Set this in production** |
| `JWT_EXPIRES_IN` | `7d` | Token lifetime |
| `CORS_ORIGIN` | `http://localhost:5173` | Comma-separated allowed origins (REST + socket) |
| `WORKER_POLL_INTERVAL_MS` | `1000` | Queue poll cadence |
| `FOLLOW_UP_DELAY_MS` | `60000` | Assignment → follow-up reminder delay |
| `SCHEDULER_ENABLED` | `true` | Turn the sweep off |
| `SCHEDULER_INTERVAL_MS` | `120000` | Sweep cadence |
| `STALE_ASSIGNMENT_MS` | `300000` | How old an assignment must be to be swept |
| `REMINDER_COOLDOWN_MS` | `600000` | Anti-spam window for repeat reminders |
| `VITE_API_URL` | *(unset)* | Frontend only — set for split deployments |

---

## 13. Troubleshooting

| Problem | Fix |
| --- | --- |
| `npm run setup` fails at the database step | `server/.env` is missing. Run step 2 of [section 3](#3-run-it-locally--step-by-step). |
| Port 4000 or 5173 already in use | Change `PORT` in `server/.env`, or stop the other process. On Windows: `Get-Process node \| Stop-Process -Force` |
| Header shows **Offline**, no live notifications | Make sure the API is running on :4000. Check the terminal for `[ws] socket.io ready`. Restart with `npm run dev`. |
| Both browser windows are logged in as the same user | They share `localStorage`. Use one normal + one **incognito/private** window, or two different browsers. |
| No notification arrives on assign | Confirm you are watching the **assignee's** window, not the admin's. The admin does not notify themselves. |
| Seed data looks wrong / want a clean slate | `npm run db:reset` |
| `PrismaClientInitializationError` | Run `npm --prefix server run db:push` to regenerate the client and sync the schema. |
| Node version errors | This needs **Node 20+**. Check with `node -v`. |

---

## 14. Project layout

```
live-crm/
├── README.md                   this file
├── Dockerfile                  single-image build (SPA + API + worker)
├── render.yaml                 one-click Render blueprint
├── package.json                root scripts: setup, dev, build
│
├── server/                     ─────────── BACKEND ───────────
│   ├── .env.example            copy to .env before running
│   ├── prisma/
│   │   ├── schema.prisma       the data model, fully commented
│   │   ├── seed.js             demo users, companies, contacts, assignments
│   │   └── ensure-seed.js      boot-time guard: seeds only an empty DB
│   ├── scripts/demo.js         end-to-end demo + smoke test
│   └── src/
│       ├── index.js            HTTP + socket + worker + scheduler
│       ├── worker.js           standalone worker entrypoint
│       ├── app.js              Express wiring; serves web/dist in production
│       ├── realtime.js         Socket.IO auth + per-user rooms
│       ├── constants.js        enum vocabulary (single source of truth)
│       ├── config.js           env parsing and defaults
│       ├── routes/             auth · users · companies · contacts ·
│       │                       assignments · notifications · ops
│       ├── services/           notification create / read / list
│       ├── queue/              queue.js · worker.js · handlers.js
│       ├── jobs/scheduler.js   idempotent stale-assignment sweep
│       ├── middleware/         auth (JWT) · error handling
│       └── lib/                errors · validation · access scopes
│
└── web/                        ─────────── FRONTEND ──────────
    ├── vite.config.js          dev proxy for /api and /socket.io
    └── src/
        ├── App.jsx             routes + auth guards
        ├── context/            AuthContext · NotificationContext (the socket)
        ├── components/         AppShell · NotificationBell · AssignPanel · ui
        ├── pages/              Login · Dashboard · Companies · CompanyDetail ·
        │                       Contacts · ContactDetail · MyBook ·
        │                       Notifications · Jobs
        └── lib/                api client · hooks · formatters
```
