# CLAUDE.md: MetroDocs project context

Read this first. It carries everything decided so far, because earlier work happened in a separate chat whose history you cannot see.

## Who you are working with
- **Ashmika**, Integrated M.Tech (Mathematics and Computing) student at IIT (ISM) Dhanbad. This is her **personal resume project** for placements.
- She knows MERN well; RabbitMQ, Docker and microservices are new to her.
- **Explain in Hinglish** (Hindi + English, simple words), step by step, with exact commands. She is on a **MacBook Air (Apple silicon)** using VS Code.
- After each phase, add a short **"Samajh lo (interview ke liye)"** section: what was built, why, and likely interview questions with answers. She must understand the code, not just have it.
- **She commits and pushes herself** (her GitHub, her history). Give her a commit message per phase; do not commit for her.
- **Never ask for or print secrets.** She pastes keys into `.env` herself. `.env` is gitignored; always check `git status` does not list it.
- Run and check what you build. When something can only be verified on her machine (Gemini calls, Atlas), say so plainly.

## Honesty rules for how the project is described
- Built on a real problem statement: **Smart India Hackathon 2025, SIH25080 (Government of Kerala / Kochi Metro Rail Limited)**. She did **not** compete in SIH and this is **not** GSoC/GSSoC work. Allowed framing: "I was going through SIH 2025 problem statements, picked Kochi Metro's, and built it independently."
- Never write fabricated metrics. Resume numbers come only from the Phase 9 evaluation.

## The problem and the product
KMRL receives thousands of documents a day (engineering drawings, maintenance job cards, invoices, safety circulars, regulatory notices, HR policies, minutes) in English, Malayalam or both, via email, SharePoint and scans. Managers lose hours finding what concerns them and compliance deadlines get missed.

**MetroDocs**: every incoming document is processed by an event-driven pipeline: text extraction (scans and Malayalam too), AI classification (type, departments, priority), bilingual summary (EN + ML), deadline extraction with the exact source line, routing to department dashboards, reminders, and escalation of overdue items to the director. Low-confidence AI results go to a human review queue; failed jobs retry, then park in a dead-letter queue.

**Roles**: records clerk (upload, pipeline status, review queue), department manager (inbox, document detail, compliance calendar, search), director (overview, escalations), admin (users and roles, system health with dead-letter retry). Access is enforced in the backend by role and department.

## Stack (each choice has a one-line defence ready)
- Frontend: React + Vite, Tailwind, React Router, TanStack Query, Axios, Socket.io-client, react-dropzone. Hosting later: Vercel.
- Backend: Node.js + Express microservices (CommonJS), npm workspaces monorepo.
- Messaging: RabbitMQ via amqplib; transactional outbox pattern.
- Data: MongoDB Atlas + Mongoose (free tier is a replica set, so transactions work).
- Files: **S3-compatible storage**. Locally **MinIO** (`pgsty/minio` image) because she has no card for AWS; the code uses the official AWS SDK, so AWS S3 or Supabase Storage later is only a `.env` change.
- AI: Google Gemini via `@google/genai`, behind an `AIProvider` interface (`shared/src/ai`). Default model `gemini-3.5-flash` (`GEMINI_MODEL`).
- Text extraction: `unpdf` for digital PDFs (old `pdf-parse` crashed on some PDFs in testing); Gemini vision for scans, images and Malayalam.
- Validation: zod. Logs: pino (pretty in dev). Passwords: bcryptjs.
- Notifications (Phase 6): Nodemailer + node-cron; email import with imapflow (Gmail app password).
- DevOps (Phase 10): Docker, docker-compose, GitHub Actions; deployment target to decide (no card: Render/Railway/free tiers; storage via Supabase S3-compatible).

## Repository layout
```
shared/src/            config, logger, db, rabbit (topology/retry/DLQ), events, identity, http helpers,
                       storage (S3), lifecycle, models/ (User, Department, Document, Outbox, Deadline), ai/
services/gateway       :4000 JWT verify, rate limits, proxy routes, request ids
services/auth-service  :4001 login, /auth/me, users (admin), departments, seed script
services/document-service :4002 upload, outbox relay, doc.failed consumer, (Phase 5: read APIs + Socket.io)
workers/ocr            q.ocr -> text -> doc.text_ready
workers/ai             q.ai -> analysis + deadlines -> doc.processed | doc.needs_review
workers/notifier       q.notifier (doc.processed/needs_review/failed) -> notifications + email; daily reminder cron
workers/email-ingest   polls Gmail IMAP, imports attachments via shared ingestFile
web/                   React app on :5173; Vite proxies /api and /socket.io to the gateway
docs/                  api-phase2/3/4.http (REST Client), samples/ (test PDFs marked SAMPLE)
docker-compose.yml     rabbitmq (5672, UI 15672), minio (9000, console 9001)
```

## Conventions to keep
- **Models live in `@metrodocs/shared`** (`require('@metrodocs/shared').models`); services never define their own copy.
- **Identity**: only the gateway reads the JWT. It strips client `x-user-*` headers, then sets `x-user-id`, `x-user-role`, `x-user-department`, `x-user-name` (URI-encoded) and `x-gateway-secret`. Services use `fromGateway(secret)`, `requireUser`, `requireRole(...)` from shared. Gateway does not parse bodies (uploads stream through).
- Routes use `asyncHandler`, zod schemas, `HttpError`, and the shared `errorHandler` (zod -> 400, duplicate key -> 409).
- **Events and queues** are defined only in `shared/src/events.js`. `setupTopology()` declares every queue at startup so events never drop. Each work queue has `<name>.retry` (15 s TTL, dead-letters back to the queue) and failures after `MAX_ATTEMPTS = 3` go to `q.dead` plus a `doc.failed` event (the failure consumer never re-emits, avoiding loops).
- A handler throws to retry; set `err.retryable = false` to skip retries (corrupt file, no text).
- **Workers are idempotent**: check `status` first; never redo finished work; if the step is done but the next event may not have been sent, re-publish it. DB updates are guarded with the expected current status. Message ids like `${documentId}:text_ready`.
- Document service publishes through the **outbox** (same transaction as the data). Relay claims rows with `lockedUntil`, so multiple instances are safe. Delivery is at-least-once.
- AI output is never trusted blindly: zod-validated (one re-ask with the error), unknown departments dropped, dates checked, each deadline's `sourceQuote` must appear in the text (else `verified: false` and confidence capped below `AI_REVIEW_THRESHOLD`, default 0.7, which routes to review with `reviewReasons`).
- Document statuses: `received -> ocr_done -> processed | needs_review`, or `failed`. Every step appends to `timeline`.
- S3 keys are content-addressed: `docs/<sha256>.<ext>`; `fileHash` is unique (duplicate upload -> 409).
- Deleting files in her folder needs her permission; prefer leaving harmless files (e.g. old `.gitkeep`).

## Running locally
```bash
cp .env.example .env     # she fills MONGO_URL, JWT_SECRET, GATEWAY_SECRET, GEMINI_API_KEY (MinIO values work as given)
npm install
npm run infra:up         # RabbitMQ + MinIO in Docker (Docker Desktop must be open)
npm run seed             # 7 departments + demo users, password Metro@1234
npm run dev              # auth, gateway, docs, ocr, ai together (concurrently)
```
Demo logins: admin@, director@, clerk@, eng.manager@, ops/mnt/fin/saf/hr .manager@ `metrodocs.dev`.
Common issue: `EADDRINUSE` on 4000-4002 means an old `npm run dev` is still running: `lsof -ti :4000,:4001,:4002 | xargs kill -9`.

## Progress
- [x] Phase 1: foundation (workspaces, shared lib, RabbitMQ, smoke test)
- [x] Phase 2: auth service + gateway (tested by her)
- [x] Phase 3: upload, MinIO storage, outbox, retry/DLQ topology (tested by her)
- [x] Phase 4: OCR + AI workers (code done and unit-tested; she was testing a fresh image upload for the vision + Malayalam path when this file was written)
- [x] Phase 5: read APIs + Socket.io (code done and tested in isolation; she tests on her Mac)
- [x] Phase 6: notifier (in-app + email, reminders, escalation) + email import worker (code done and tested in isolation)
- [x] Phase 7: frontend foundation + clerk pages (web/: Vite 7, React 19, Tailwind 4, React Router 7, TanStack Query, socket.io-client; login, layout + bell, Upload, Pipeline, Review queue, Document detail; all role pages built in Phase 8)
- [x] Phase 8: manager (Inbox, Compliance with assign/done, Search), director (Overview, Escalations), admin (System health with retry/purge, Users and roles); auth-service GET /users/team; pages lazy-loaded
- [x] Phase 9: Jest unit tests (19, run in isolation) + API tests with mongodb-memory-server (run on her Mac); eval set of 30 synthetic labelled PDFs (eval/documents.js) + eval-run script; real numbers come from her eval run (eval/results/latest.md)
- [~] Phase 10: Dockerfile (one image: web build + backend; compose runs it per service, start-all.js runs all in one container), compose profile "app", gateway serves web/dist via WEB_DIST and listens on $PORT, S3_PUBLIC_ENDPOINT for signed links, GitHub Actions CI (tests, web build, image to GHCR, Render deploy hook if secret set). Deployment target still to choose (no card).
- [ ] Phase 11: README, demo, resume

## Remaining plan (nothing is cut; she wants the full scope)
**Phase 5, document-service read APIs + Socket.io**
- `GET /documents`: list with filters (status, department, docType, priority, date), pagination; managers see only their department; clerks see pipeline view.
- `GET /documents/:id`: full detail incl. deadlines, signed URL to original (`storage.signedUrl`), timeline.
- `GET /documents/search?q=`: Mongo text search, department-filtered for managers.
- Review queue: `GET /documents/review`, `POST /documents/:id/review` (clerk/admin confirm or change departments; sets status processed, creates/keeps deadlines, publishes doc.processed via outbox).
- Deadlines: `GET /deadlines` (calendar by department/date range/status), `PATCH /deadlines/:id` (assign, mark done).
- Notifications collection + `GET /notifications`, `PATCH /notifications/:id/read` (model needed in shared).
- Stats for director: per-department counts, on-time %, overdue list, average processing time.
- Admin: list `q.dead` messages and retry one (move back to original queue, reset document status) via RabbitMQ (`channel.get`/`sendToQueue`) or the management API.
- Socket.io on document-service (proxy websockets through the gateway with JWT check on handshake); rooms per department and per document; emit on status changes (consume `doc.*` events in a queue for the document service).
- Add these routes to the gateway route table where missing; add `docs/api-phase5.http`.

**Phase 6, notifier worker + email import**: in-app + email notification to department managers on `doc.processed`; clerk notified on `doc.needs_review`; daily cron: reminder 3 days before due, mark overdue, escalate to director and department head; record `remindersSent`; email import via IMAP (attachments -> same ingest path, `source: 'email'`, dedupe by hash).

**Phase 7-8, frontend (web/)**: Vite + React + Tailwind; login, auth context, Axios interceptor, role-protected routes, sidebar layout; pages per role as listed above; live status via Socket.io; empty/loading/error states; language toggle EN/ML on summaries; deadline quote shown with verified badge.

**Phase 9**: Jest + Supertest API tests (upload rules, duplicate, role and department access); labelled set of 30 KMRL-style documents (marked samples) and an evaluation script for deadline precision/recall and processing time; record real numbers.

**Phase 10**: Dockerfile per service, full docker-compose, GitHub Actions (lint, test, build, push images, deploy), health checks, deployment choice without a card.

**Phase 11**: README with architecture diagram and evaluation results, demo video script, resume bullets from measured numbers.

A visual blueprint of all of this (problem, stack defences, architecture, role dashboards, module plan) was published as the "MetroDocs Blueprint" page in the earlier chat.
