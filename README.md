# Live CRM — CRM with a live notification system

A small CRM where an admin manages **companies** and **contacts**, assigns them to people
on the team with a **role**, and the assigned user gets an **instant notification**. Every
notification is saved in the database, so it's still there after a refresh, a reconnect, or
a server restart.

This is my submission for the *Live CRM Notification System* internship assignment.

**You can run the whole thing with three commands. No Docker, no Redis, no database server to install.**

```bash
npm install && npm run setup
npm run dev
# then open http://localhost:5173
```

---

## Table of contents

1. [What it does](#1-what-it-does)
2. [Requirements checklist](#2-requirements-checklist)
3. [Running it locally, step by step](#3-running-it-locally-step-by-step)
4. [Testing live notifications, step by step](#4-testing-live-notifications-step-by-step)
5. [Automated check (one command)](#5-automated-check-one-command)
6. [Architecture](#6-architecture)
7. [Database design](#7-database-design)
8. [How the live notifications work](#8-how-the-live-notifications-work)
9. [The background process](#9-the-background-process)
10. [API reference](#10-api-reference)
11. [Assumptions and trade-offs](#11-assumptions-and-trade-offs)
12. [Deployment](#12-deployment)
13. [Troubleshooting](#13-troubleshooting)
14. [Project layout](#14-project-layout)

---

## 1. What it does

| | |
| --- | --- |
| **Companies** | Create, list, filter, view. Status, industry, annual value, notes. |
| **Contacts** | Create, list, filter, view. A contact can belong to a company. |
| **Role-based assignments** | Assign any user to a company *or* a contact as `OWNER`, `ACCOUNT_MANAGER`, `COLLABORATOR` or `VIEWER`. |
| **Live notifications** | The assigned user sees a toast and a bell badge in about a second, without refreshing. |
| **Saved notifications** | Every notification is a row in the database. Unread list, mark as read, full history page. |
| **Only the right user gets it** | Sent to a private per-user socket room. Nobody else receives it. |
| **Background process** | A durable job queue plus a scheduled sweep that create notifications on their own. |

**Stack:** Node + Express + Socket.IO + Prisma + SQLite on the backend, React + Vite + Tailwind on the frontend, JWT for auth.

---

## 2. Requirements checklist

Everything the brief asked for, and where I implemented it.

| Requirement | Status | Where |
| --- | --- | --- |
| Companies can be created and managed | Done | [`routes/companies.js`](server/src/routes/companies.js), UI in [`pages/Companies.jsx`](web/src/pages/Companies.jsx) |
| Contacts can be created and managed | Done | [`routes/contacts.js`](server/src/routes/contacts.js), UI in [`pages/Contacts.jsx`](web/src/pages/Contacts.jsx) |
| Contacts can be related to companies | Done | `Contact.companyId` → `Company` in [`schema.prisma`](server/prisma/schema.prisma) |
| Users assigned to companies/contacts **with a role** | Done | `Assignment` model, [`routes/assignments.js`](server/src/routes/assignments.js) |
| Admin assigns, assigned user gets a **live** notification | Done | [`realtime.js`](server/src/realtime.js), [`queue/handlers.js`](server/src/queue/handlers.js) |
| Notifications **saved** in the database | Done | `Notification` model, written before the socket emit |
| Users can see **unread** notifications | Done | `GET /api/notifications?status=unread`, bell badge and Unread filter |
| Users can **mark as read** | Done | `PATCH /api/notifications/:id/read`, `POST /api/notifications/read-all` |
| A **background process** creates notifications | Done | [`queue/worker.js`](server/src/queue/worker.js) and [`jobs/scheduler.js`](server/src/jobs/scheduler.js) |
| Don't broadcast to all users | Yes | There is no `io.emit` in the codebase. Everything goes through `emitToUser()` into room `user:<id>` |
| Don't keep notifications only in memory | Yes | The row is written first, the socket push happens after |
| Don't hardcode the whole flow | Yes | Generic CRUD and a generic queue. Any user, record and role combination works |
| Database setup / migrations | Done | `npm run setup` runs `prisma db push` |
| Seed data | Done | [`prisma/seed.js`](server/prisma/seed.js), 4 users, 5 companies, 6 contacts, 5 assignments |
| README with setup and test steps | Done | Sections 3 and 4 below |
| Assumptions and architecture | Done | Sections 6 and 11 |
| Live deployed URL | **Not deployed** | My reason and the full deploy config are in [section 12](#12-deployment) |

---

## 3. Running it locally, step by step

### What you need

- **Node.js 20 or newer** (I built this on Node 24). Check with `node -v`.
- **npm**, which comes with Node. Check with `npm -v`.

Nothing else. No database server, no Docker, no Redis.

### Step 1: get the code

```bash
git clone https://github.com/kh-bikash/live-crm.git
cd live-crm
```

### Step 2: create the server env file

**macOS / Linux:**
```bash
cp server/.env.example server/.env
```

**Windows (PowerShell):**
```powershell
Copy-Item server\.env.example server\.env
```

The defaults are fine for local development, you don't need to edit anything.

### Step 3: install and set up the database

```bash
npm install
npm run setup
```

`npm run setup` does three things:
1. installs the backend dependencies in `server/`
2. installs the frontend dependencies in `web/`
3. creates the SQLite database from the Prisma schema and **loads the seed data**

At the end you should see this:

```
Seeded 4 users, 5 companies, 6 contacts, 5 assignments.

Sign in with any of these — password: password123
  ADMIN  admin@livecrm.test  (Ava Reyes)
  MEMBER daniel@livecrm.test  (Daniel Okafor)
  MEMBER mei@livecrm.test  (Mei Tanaka)
  MEMBER sofia@livecrm.test  (Sofia Marchetti)
```

### Step 4: start it

```bash
npm run dev
```

This runs the backend and the frontend together:

```
[api] [api]  http://localhost:4000
[api] [ws]   socket.io ready
[api] [worker] polling every 1000ms
[api] [scheduler] sweeping every 120000ms
[web]   ➜  Local:   http://localhost:5173/
```

### Step 5: open it and log in

Go to **http://localhost:5173**

| Email | Password | Role | What they can do |
| --- | --- | --- | --- |
| `admin@livecrm.test` | `password123` | **Admin** | Create records, assign and unassign, see everything, view the job queue |
| `daniel@livecrm.test` | `password123` | Member | Only sees the records assigned to him |
| `mei@livecrm.test` | `password123` | Member | Same |
| `sofia@livecrm.test` | `password123` | Member | Same |

The login page has a button for each account, so you don't have to type them out.

> **Next, go to [section 4](#4-testing-live-notifications-step-by-step) to test the live notification flow.**

### Other commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the API (:4000) and the web app (:5173) together |
| `npm run dev:server` | Just the API |
| `npm run dev:web` | Just the frontend |
| `npm run db:reset` | Wipe and reload the seed data |
| `npm run build` | Production build of the frontend |
| `node server/scripts/demo.js` | Automated end-to-end test of the whole flow, see [section 5](#5-automated-check-one-command) |

---

## 4. Testing live notifications, step by step

This is the demo flow from the brief. **You need two browser windows logged in as two
different users at the same time.**

### Setting up two sessions

The auth token is kept in `localStorage`, so two normal tabs would share one login. Use:

- **Window A**: a normal window, log in as **`admin@livecrm.test`**
- **Window B**: an **incognito / private** window, log in as **`daniel@livecrm.test`**

Put them side by side so you can watch both.

*(Two different browsers, like Chrome and Firefox, work just as well.)*

Check that both are connected: each window shows a green dot labelled **Live** in the
top-right. That means the websocket is up.

---

### Step 1: admin creates a company

**In Window A (admin):**

1. Click **Companies** in the left sidebar.
2. Click **+ New company**.
3. Type the name **`Acme Corp`**. Domain, industry, status and value are optional.
4. Click **Create company**.

`Acme Corp` shows up in the table with **Unassigned** in the *Assigned team* column.

---

### Step 2: admin assigns it to a user with a role

**In Window A (admin):**

1. Click **Acme Corp** in the table to open it.
2. On the right there's an **Assigned team** panel.
3. Under **Assign to**, pick **Daniel Okafor**.
4. Under **Role**, pick **Owner**.
5. Click **Assign**.

---

### Step 3: the assigned user gets a LIVE notification

**Now look at Window B (Daniel). Don't refresh it.**

Within about a second you'll see:

- A **toast in the bottom-right corner**:
  > **You have been assigned to Acme Corp**
  > Ava Reyes assigned you to Acme Corp as Owner.
- The **bell icon** at the top-right gets a **blue unread badge**.
- The **Notifications** item in the sidebar shows an unread count.

That's the main requirement: it arrived with no page refresh and no polling.

> **To check that other users don't get it:** open a third window (another private window,
> or a different browser), log in as **`mei@livecrm.test`**, and do step 2 again with a
> different company. Mei only ever gets a notification when *she* is the one being
> assigned. Daniel's notifications never reach her, because each notification goes into a
> private per-user socket room instead of being broadcast.

---

### Step 4: the notification shows up in the list

**In Window B (Daniel):**

1. Click the **bell icon** at the top-right. The dropdown shows the notification,
   highlighted as unread with a coloured dot.
2. Click **Notifications** in the sidebar for the full page, which has **All / Unread /
   Read** filters.
3. Click **My book** in the sidebar. **Acme Corp** is now listed as a record he owns.

**To prove it's in the database and not just in memory: press F5 and reload the page.**
The notification is still there and still unread. You can also stop the server with
`Ctrl+C`, start it again with `npm run dev`, reload, and it's still there.

---

### Step 5: the user marks it as read

**In Window B (Daniel):**

1. On the **Notifications** page, hover over the notification and click **Mark read**.
   (Or open the bell and click **Mark all read**.)
2. The unread badge clears and the row stops being highlighted.
3. Switch to the **Read** filter, and it's there.
4. Reload the page. It's still marked read.

Clicking a notification also marks it read and takes you to the record it's about.

---

### Step 6: a background process creates another notification

There are **two** background flows here, and both are real background work.

#### 6a. On demand, instantly

**In Window A (admin):**

1. Click **Background jobs** in the sidebar. This page is admin-only.
2. Under *Trigger a background flow*, pick **Daniel Okafor**.
3. Click **Queue digest job**.

**Look at Window B.** A second notification arrives live:

> **Your portfolio summary**
> You are assigned to 1 company and 0 contacts.

Notice the author line says **System** instead of a person's name. That's because the
background worker created it (`actorId` is `null`), not a user action.

Back in Window A, the **Recent jobs** table now shows a `Daily Digest` job that went
`PENDING → PROCESSING → DONE`, along with its payload and attempt count.

#### 6b. Automatically, without clicking anything

**Wait about 60 seconds after step 2** and don't touch anything.

A third notification shows up in Window B on its own:

> **Follow up on Acme Corp**
> You are the Owner for Acme Corp. Log an update or schedule the next touchpoint.

When the assignment was created it automatically queued a **delayed follow-up job**. A
minute later the worker picked it up and delivered it. Nothing triggered this manually.

I set the delay to 60 seconds so it's actually watchable during a demo. In production
you'd want hours or days, which is the `FOLLOW_UP_DELAY_MS` setting in `server/.env`.

There's also a **scheduled sweep** that runs every 2 minutes looking for assignments that
have gone quiet. If you don't want to wait for it, click **Run follow-up sweep** on the
Background jobs page.

---

### What you just covered

| Demo requirement from the brief | Step |
| --- | --- |
| 1. Admin creates or selects a company/contact | Step 1 |
| 2. Admin assigns it to a user with a role | Step 2 |
| 3. The assigned user receives a live notification | Step 3 |
| 4. The notification is visible in the notification list | Step 4 |
| 5. The user can mark the notification as read | Step 5 |
| 6. A background process creates another notification | Step 6 |
| Other users don't receive it | Step 3, the callout |
| Notifications aren't in-memory only | Step 4, the reload test |

---

## 5. Automated check (one command)

If you'd rather not click through it, start the app and open a **second terminal**:

```bash
node server/scripts/demo.js
```

It logs in as three users, opens two real websockets, and checks every requirement,
including the negative one. It exits with a non-zero code if anything fails, so I also
used it as a smoke test while building.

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

You can point it at any deployment:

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
                        │  (stale accounts) │        │  (written FIRST)   │
                        └───────────────────┘        └────────────────────┘
```

**What happens when the admin clicks Assign:**

1. `POST /api/assignments` validates the request and checks that the caller is an admin.
2. In **one transaction**, it inserts the `Assignment` row **and** a `Job` row.
3. It responds `201` to the admin right away and nudges the worker.
4. The worker claims the job, builds the message, and **writes the `Notification` row**.
5. Then it emits `notification:new` into the room `user:<assigneeId>`.
6. The assignee's browser shows the toast and bumps the bell badge.

**Why I picked each piece:**

| Layer | Choice | Reason |
| --- | --- | --- |
| API | Express 4 | Small and boring, easy to read. |
| Real-time | Socket.IO | Rooms give you per-user delivery for free, and it falls back to long-polling behind proxies that block websockets. |
| Database | SQLite through Prisma | You run `npm run setup` and it works. No container, no connection string to configure. Prisma keeps the schema declarative and readable. |
| Queue | A `Job` table plus a polling worker | Durable and transactional without pulling in Redis. More on this in [section 9](#9-the-background-process). |
| Frontend | React + Vite + Tailwind + React Router | Quick dev loop, and Tailwind keeps the UI plain and consistent. |
| Auth | JWT (HS256) with bcrypt hashes | One token works for both the REST calls and the websocket handshake. |

---

## 7. Database design

Six tables. They're fully commented in [`server/prisma/schema.prisma`](server/prisma/schema.prisma).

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

### Going table by table

**`User`** — `role` here is the *global* role, either `ADMIN` or `MEMBER`. It decides who
can create records and hand out assignments. The per-record permission is a separate thing
and lives in `Assignment`, so there's room to grow into a richer permission model later.

**`Company`** — the account. Has many contacts and many assignments.

**`Contact`** — a person. `companyId` is **nullable**, so a contact can exist without a
company. Deleting a company sets it to `NULL` instead of deleting the person along with it.

**`Assignment`** — links a user to a record and carries the role.

I modelled this as **one table with two nullable foreign keys** (`companyId`, `contactId`)
plus an `entityType` column to say which one is in use, instead of two separate
`CompanyAssignment` and `ContactAssignment` tables. My reasoning:

- **In favour:** "everything assigned to me", which is the query this product runs most
  often, becomes a single indexed read on `userId`. And the notification and permission
  logic only has to be written once instead of twice.
- **Against:** the database can't enforce "exactly one of the two FKs is set". I enforce
  that in the service layer instead. That's the real downside of this design and I'd rather
  say it plainly than pretend it isn't there.
- `@@unique([userId, companyId])` and `@@unique([userId, contactId])` mean a user can hold
  at most **one role per record**. If you assign someone who's already on the record, it
  **updates** their role and tells them about the change, instead of erroring out or
  creating a duplicate row.

**`Notification`** — one row per recipient. I deliberately denormalised it: `title`, `body`
and `link` are written when it's created rather than being computed on read. That way the
list renders from one query, and old notifications still say the right thing even if the
company gets renamed or deleted later. Indexed on `[userId, readAt]` for the unread badge
and `[userId, createdAt]` for the list. `readAt` is `NULL` while unread and gets a
timestamp once read.

**`Job`** — the durable queue, covered in [section 9](#9-the-background-process).

---

## 8. How the live notifications work

### Write the row first, then push

[`createNotification()`](server/src/services/notifications.js) **always writes the database
row before it emits anything**. The socket is just there to make it fast. If the recipient
is offline, has the tab closed, or the server restarted halfway through, the notification
is still sitting there waiting in `GET /api/notifications`.

### Per-user delivery, never a broadcast

When a socket connects, Socket.IO checks the JWT **during the handshake**, so an
unauthenticated socket is rejected before the connection is even accepted. The socket then
joins exactly one room, `user:<userId>` ([`server/src/realtime.js`](server/src/realtime.js)).

Everything that gets sent goes through `emitToUser(userId, event, payload)`, which targets
that one room.

> **There is no `io.emit` anywhere in this project.** I'm not sending notifications to
> everyone and hiding the wrong ones on the client. They never leave the server for the
> wrong user in the first place.

### Socket events

| Event | Payload | What it's for |
| --- | --- | --- |
| `notification:new` | `{ notification, unreadCount }` | A new notification for this user |
| `notification:read` | `{ id, unreadCount }` | Keeps the user's **other tabs** in sync |
| `notification:read-all` | `{ unreadCount: 0 }` | Same thing, for mark-all-read |

### Read state

Tracked per notification with the `readAt` timestamp, where `NULL` means unread. `PATCH
/api/notifications/:id/read` scopes its update by `userId`, so you **can't** mark someone
else's notification as read even if you guess their notification ID.

### Reconnecting

Socket.IO handles this with its built-in backoff. The header has a **Live / Offline**
indicator so you can see the state, and the client re-fetches the list when it mounts.
Anything that happened while you were disconnected is already in the database.

---

## 9. The background process

Two parts: a **durable job queue with a worker**, and a **scheduled sweep**.

### 9a. Transactional outbox, then the worker

Assigning a user doesn't create the notification inline. It writes the assignment and a
`Job` row **in the same database transaction**:

```js
await prisma.$transaction(async (tx) => {
  const saved = await tx.assignment.create({ ... });
  await enqueue({ type: 'ASSIGNMENT_NOTIFY', payload: { assignmentId: saved.id } }, tx);
});
```

**Why go to the trouble, when `await createNotification(...)` on the next line is shorter?**

Because that line can fail *after* the assignment has already been committed, and then
you've got a user who owns an account that nobody ever told them about. With the outbox
either both rows commit or neither does, and if the worker crashes mid-job it just picks
the job up again when it restarts. This is the one spot in the app where I thought the
extra table was worth it.

**The worker** ([`queue/worker.js`](server/src/queue/worker.js)):

- polls for jobs whose `runAt` has passed
- **claims** each one with a conditional `updateMany({ where: { id, status: 'PENDING' } })`,
  so a row can only move `PENDING → PROCESSING` once and two workers can never pick up the
  same job
- runs the handler and marks the job `DONE`
- if it fails, **retries with exponential backoff** up to `maxAttempts` (5 by default)
  before parking the job as `FAILED` with the error message on it
- on boot, **requeues anything stuck in `PROCESSING`** from a previous crash

**The handlers** ([`queue/handlers.js`](server/src/queue/handlers.js)):

| Job type | What it creates | What triggers it |
| --- | --- | --- |
| `ASSIGNMENT_NOTIFY` | *"You have been assigned to Acme Corp"*, and queues the delayed follow-up | Assignment created or role changed |
| `ASSIGNMENT_REMOVED` | *"You were removed from Acme Corp"*. The payload carries a snapshot, since the row is already gone by then | Unassign |
| `FOLLOW_UP_REMINDER` | *"Follow up on Acme Corp"*, with `actorId` as `null` so it shows as system-generated | The delayed chain and the scheduled sweep |
| `DAILY_DIGEST` | *"You are assigned to 3 companies and 2 contacts"* | Admin button, or a schedule |

### 9b. The scheduled sweep

[`jobs/scheduler.js`](server/src/jobs/scheduler.js) runs on an interval, looks for
assignments that have gone quiet, and queues `FOLLOW_UP_REMINDER` jobs for whoever they're
assigned to.

It's **idempotent**, which mattered to me: it skips anyone who already got a reminder for
that record inside the cooldown window, and skips records that already have a reminder
sitting in the queue. Running it twice won't double-notify anyone.

### 9c. Watching it happen

The **Background jobs** page (admin only) shows the queue counts by status, the last 25
jobs with their payloads and attempt counts, and two buttons: *Queue digest job* and *Run
follow-up sweep*. Both of them **queue real jobs that the real worker picks up**, neither
one skips the queue. They're there so you can demo the background flow on demand instead of
sitting around waiting for a timer.

### 9d. Running the worker on its own

The worker runs **in the same process as the API** so the demo stays a single command. It
only talks to the database though, so this runs the exact same loop separately:

```bash
node server/src/worker.js
```

Job claiming is atomic, so running both at the same time is safe.

---

## 10. API reference

Base URL: `http://localhost:4000`

Everything except `POST /api/auth/login` and `GET /api/meta` needs the header
`Authorization: Bearer <token>`.

| Method | Path | Access | Description |
| --- | --- | --- | --- |
| `POST` | `/api/auth/login` | public | `{ email, password }` → `{ token, user }` |
| `GET` | `/api/auth/me` | any | Current user |
| `GET` | `/api/meta` | public | Enum vocabulary (roles, statuses) |
| `GET` | `/api/users` | any | Directory for the assignment picker |
| `GET` | `/api/companies` | any | `?q=&status=&mine=true`, scoped to what you're allowed to see |
| `GET` | `/api/companies/:id` | any | Company with its contacts and assignments |
| `POST` | `/api/companies` | **admin** | Create |
| `PATCH` | `/api/companies/:id` | **admin** | Update |
| `DELETE` | `/api/companies/:id` | **admin** | Delete |
| `GET` | `/api/contacts` | any | `?q=&companyId=&mine=true` |
| `GET` | `/api/contacts/:id` | any | Contact with company and assignments |
| `POST` | `/api/contacts` | **admin** | Create |
| `PATCH` | `/api/contacts/:id` | **admin** | Update |
| `DELETE` | `/api/contacts/:id` | **admin** | Delete |
| `GET` | `/api/assignments/mine` | any | Everything assigned to you |
| `GET` | `/api/assignments` | any | `?entityType=&entityId=&userId=` |
| `POST` | `/api/assignments` | **admin** | `{ userId, entityType, entityId, role }`, **this is the call that queues the notification** |
| `DELETE` | `/api/assignments/:id` | **admin** | Unassign and notify |
| `GET` | `/api/notifications` | own only | `?status=all\|unread\|read&limit=&cursor=` |
| `GET` | `/api/notifications/unread-count` | own only | `{ unreadCount }` |
| `PATCH` | `/api/notifications/:id/read` | own only | Mark one as read |
| `POST` | `/api/notifications/read-all` | own only | Mark all as read |
| `GET` | `/api/jobs` | **admin** | Queue inspector |
| `POST` | `/api/jobs/digest` | **admin** | Queue a `DAILY_DIGEST` job |
| `POST` | `/api/jobs/sweep` | **admin** | Run the scheduled sweep right now |
| `GET` | `/api/realtime/status` | any | How many live sockets you currently have |
| `GET` | `/health` | public | Liveness probe |

### Full curl walkthrough

Needs [`jq`](https://jqlang.github.io/jq/). Run it with the app started.

```bash
# 1. Log in as the admin and grab the token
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

# 4. Assign it. THIS is the call that fires the live notification
curl -s localhost:4000/api/assignments \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d "{\"userId\":\"$USER\",\"entityType\":\"COMPANY\",\"entityId\":\"$COMPANY\",\"role\":\"OWNER\"}" | jq

# 5. Read it back as the assigned user
DTOKEN=$(curl -s localhost:4000/api/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"daniel@livecrm.test","password":"password123"}' | jq -r .token)

NOTIF=$(curl -s "localhost:4000/api/notifications?status=unread" \
  -H "Authorization: Bearer $DTOKEN" | jq -r '.items[0].id')

curl -s "localhost:4000/api/notifications?status=unread" -H "Authorization: Bearer $DTOKEN" | jq

# 6. Mark it as read
curl -s -X PATCH "localhost:4000/api/notifications/$NOTIF/read" \
  -H "Authorization: Bearer $DTOKEN" | jq

# 7. Kick off the background job flow
curl -s localhost:4000/api/jobs/digest \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d "{\"userId\":\"$USER\"}" | jq

# 8. Look at the queue
curl -s localhost:4000/api/jobs -H "Authorization: Bearer $TOKEN" | jq .counts
```

### Error format

Same shape on every endpoint:

```json
{ "error": "Validation failed", "details": [{ "field": "name", "message": "Name is required" }] }
```

`400` validation, `401` not logged in, `403` not allowed, `404` not found, `409` conflict.

---

## 11. Assumptions and trade-offs

### What I assumed

1. **Two global roles are enough.** `ADMIN` creates records and hands out assignments,
   `MEMBER` works on what they're given. Real CRMs have team hierarchies and sharing rules,
   but the brief needs "an admin assigns to a user", so that's what I built. I kept the
   per-record role separate so there's somewhere to grow.
2. **Members only see what they're assigned to**, plus the contacts at their companies. The
   brief didn't ask for record-level visibility, but a CRM without it felt wrong to me, and
   it makes the "correct user" requirement something you can see in the product rather than
   only in a socket event.
3. **Assignment is what triggers a notification.** Editing a company doesn't notify anyone.
   Assigning, changing a role and unassigning do.
4. **Re-assigning updates the role** instead of erroring, and tells the user their role
   changed. Assigning the *same* role again is deliberately a no-op that notifies nobody,
   otherwise a double-click would spam the person.
5. **The follow-up delay is 60 seconds** so you can actually watch it during a demo. In
   production it'd be hours or days (`FOLLOW_UP_DELAY_MS`).
6. **Notification text is denormalised** at creation time. A notification is a record of
   what was true when it fired, not a live view of the entity.
7. **The seeded passwords are shared and weak** (`password123`). They're demo fixtures, not
   a real credential model.

### Trade-offs I'd revisit at scale

| Decision | Why it works here | What I'd change in production |
| --- | --- | --- |
| **SQLite** | Zero setup for whoever's reviewing this, and no app code depends on it | Postgres, which is a one-line provider change (below). SQLite serialises writes and would become a bottleneck under real concurrency. |
| **Polling worker at 1s** | Durable with no extra dependency. Assignment writes also nudge the worker, so delivery isn't actually limited by the poll interval | BullMQ with Redis, or Postgres `LISTEN/NOTIFY`, for push-based dispatch and better throughput |
| **One Socket.IO process** | Rooms are in-process, which is correct for a single node | `@socket.io/redis-adapter` so rooms work across instances. That's the only change needed to run more than one API pod. |
| **Polymorphic `Assignment`** | One indexed query for "my book", and the notification logic is written once | I'd keep it, but add a database-level `CHECK` constraint once it's on Postgres |
| **JWT in `localStorage`** | Simple, and it works for the websocket handshake without cookie and CORS plumbing | httpOnly refresh cookie with a short-lived access token. `localStorage` can be read by XSS. |
| **Fetching all 50 notifications** | Fine at demo volume, and the API already returns a cursor | Wire the cursor pagination into the UI, and archive rows older than a few months |
| **No unit tests** | I put the time into the end-to-end script instead, since it covers the flows that actually matter here | Vitest around the queue (the claim and retry logic) and the access-scope helpers |

**Things I deliberately left out:** sign-up, password reset, email and push channels,
notification preferences, activity timeline, deals/pipeline, audit log, i18n.

### Switching to Postgres

1. In `server/prisma/schema.prisma`, set `provider = "postgresql"`
2. `DATABASE_URL="postgresql://user:pass@host:5432/livecrm"`
3. `npx prisma db push && npm run db:seed`

No application code changes needed. The `String` enum columns and the JSON-string job
payload work as they are, and can be tightened into native enums and `Json` afterwards.

---

## 12. Deployment

### Why there's no live URL

I haven't deployed a public instance. I didn't have a cloud account or deploy credentials
available for this, and I didn't want to stand one up under an account that isn't mine.

Everything needed to deploy it in a few minutes is in the repo:

- a working **`Dockerfile`** that builds one image with the SPA, API and worker
- a **`render.yaml`** blueprint with a persistent disk
- a boot-time seed guard so redeploys never wipe existing data
- **`node server/scripts/demo.js`** with `API_URL=…`, which verifies any deployment
  end-to-end in about ten seconds

Running it locally is three commands, in [section 3](#3-running-it-locally-step-by-step).

### Single-origin setup

The API serves the built frontend whenever `web/dist` exists, so the whole thing deploys as
**one service on one origin**. That means no CORS config to get wrong, and the websocket
shares the host.

### Option A: Docker, anywhere

```bash
docker build -t live-crm .
docker run -p 4000:4000 -v live-crm-data:/data \
  -e JWT_SECRET=$(openssl rand -hex 32) live-crm
# → http://localhost:4000
```

### Option B: Render (blueprint included)

1. Push the repo to GitHub.
2. In the Render dashboard, go to **New → Blueprint** and pick the repo.
3. Render reads [`render.yaml`](render.yaml) and sets up the service, a 1 GB disk for the
   SQLite file at `/data`, a generated `JWT_SECRET`, and a `/health` check.
4. On first boot it runs `prisma db push` and seeds the demo data **only if the database is
   empty**.

Fly.io, Railway or a plain VPS work the same way. Two things they need:

- a **persistent volume** for the SQLite file
- a platform that **doesn't kill websockets**. Render, Fly and Railway all handle them.
  Serverless function platforms like Vercel and Netlify functions don't, which is why I
  didn't split the frontend off onto one.

### Option C: frontend and API on different hosts

1. Deploy the API and set `CORS_ORIGIN` to the frontend's origin.
2. Build the frontend with `VITE_API_URL=https://your-api.example.com`.

### Environment variables

| Variable | Default | What it does |
| --- | --- | --- |
| `DATABASE_URL` | `file:./dev.db` | Prisma connection string |
| `PORT` | `4000` | API port |
| `JWT_SECRET` | dev fallback | **Set this in production** |
| `JWT_EXPIRES_IN` | `7d` | Token lifetime |
| `CORS_ORIGIN` | `http://localhost:5173` | Comma-separated allowed origins, for both REST and the socket |
| `WORKER_POLL_INTERVAL_MS` | `1000` | How often the queue is polled |
| `FOLLOW_UP_DELAY_MS` | `60000` | Delay between an assignment and its follow-up reminder |
| `SCHEDULER_ENABLED` | `true` | Turn the sweep off |
| `SCHEDULER_INTERVAL_MS` | `120000` | How often the sweep runs |
| `STALE_ASSIGNMENT_MS` | `300000` | How old an assignment has to be before the sweep touches it |
| `REMINDER_COOLDOWN_MS` | `600000` | Anti-spam window for repeat reminders |
| `VITE_API_URL` | *(unset)* | Frontend only, set it for split deployments |

---

## 13. Troubleshooting

| Problem | Fix |
| --- | --- |
| `npm run setup` fails at the database step | `server/.env` is missing. Do step 2 in [section 3](#3-running-it-locally-step-by-step). |
| Port 4000 or 5173 is already in use | Change `PORT` in `server/.env`, or stop the other process. On Windows: `Get-Process node \| Stop-Process -Force` |
| Header says **Offline** and nothing arrives live | Make sure the API is running on :4000. Look for `[ws] socket.io ready` in the terminal. Restart with `npm run dev`. |
| Both browser windows are logged in as the same person | They're sharing `localStorage`. Use one normal window and one **incognito/private** window, or two different browsers. |
| No notification when you assign | Check that you're watching the **assignee's** window, not the admin's. The admin doesn't notify themselves. |
| Seed data looks off, want a clean slate | `npm run db:reset` |
| `PrismaClientInitializationError` | Run `npm --prefix server run db:push` to regenerate the client and sync the schema. |
| Node version errors | You need **Node 20+**. Check with `node -v`. |

---

## 14. Project layout

```
live-crm/
├── README.md                   this file
├── Dockerfile                  single image: SPA + API + worker
├── render.yaml                 Render blueprint
├── package.json                root scripts: setup, dev, build
│
├── server/                     ─────────── BACKEND ───────────
│   ├── .env.example            copy this to .env before running
│   ├── prisma/
│   │   ├── schema.prisma       the data model, commented
│   │   ├── seed.js             demo users, companies, contacts, assignments
│   │   └── ensure-seed.js      boot-time guard, only seeds an empty DB
│   ├── scripts/demo.js         end-to-end demo and smoke test
│   └── src/
│       ├── index.js            HTTP + socket + worker + scheduler
│       ├── worker.js           standalone worker entrypoint
│       ├── app.js              Express wiring, serves web/dist in production
│       ├── realtime.js         Socket.IO auth and per-user rooms
│       ├── constants.js        the enum vocabulary, single source of truth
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
        ├── App.jsx             routes and auth guards
        ├── context/            AuthContext · NotificationContext (the socket)
        ├── components/         AppShell · NotificationBell · AssignPanel · ui
        ├── pages/              Login · Dashboard · Companies · CompanyDetail ·
        │                       Contacts · ContactDetail · MyBook ·
        │                       Notifications · Jobs
        └── lib/                api client · hooks · formatters
```
