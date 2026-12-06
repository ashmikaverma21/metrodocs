# MetroDocs

AI document intelligence platform for Kochi Metro Rail Limited, built on the real problem statement **SIH25080** from Smart India Hackathon 2025 (independent personal project).

Every incoming document (English or Malayalam, digital or scanned) is read, classified, summarised in both languages, scanned for compliance deadlines and routed to the right department, with reminders and escalation until the work is done.

## Repository layout

```
metrodocs/
├── shared/                 # logger, config, MongoDB + RabbitMQ clients, event names
├── services/
│   ├── gateway/            # API gateway: JWT check, rate limit, routing
│   ├── auth-service/       # users, departments, login
│   └── document-service/   # upload, outbox, read APIs, Socket.io
├── workers/
│   ├── ocr/                # text extraction (pdf-parse, Gemini vision)
│   ├── ai/                 # classify, summarise, deadlines (Gemini)
│   └── notifier/           # in-app + email alerts, reminders, escalation, email import
├── web/                    # React + Vite frontend
├── scripts/                # smoke tests, seed, evaluation
└── docker-compose.yml
```

## Run locally

```bash
cp .env.example .env        # then fill in your own keys
npm install                 # installs all workspaces
npm run infra:up            # starts RabbitMQ and MinIO (S3-compatible storage) in Docker
npm run smoke               # checks publish/consume works
npm run seed                # creates departments and demo users
npm run dev                 # starts every service and the web app (http://localhost:5173)
```

API requests to try: `docs/api-phase2.http`, `docs/api-phase3.http` (VS Code REST Client extension). Sample files: `docs/samples/`.

## Run everything in Docker

```bash
npm run docker:up           # builds one image, starts RabbitMQ, MinIO and all 7 services
                            # open http://localhost:4000 (the gateway serves the web app too)
npm run docker:logs         # follow the logs
npm run docker:down         # stop
```

CI (GitHub Actions, `.github/workflows/ci.yml`): every push runs the unit and API tests, builds the web app and the Docker image; pushes to `main` publish the image to GitHub Container Registry and trigger the deploy hook when configured.

## Tests and evaluation

```bash
npm test                    # unit + API tests (first run downloads an in-memory MongoDB once)
npm run eval:generate       # writes the 30-document labelled evaluation set
npm run eval:run            # runs it through the live pipeline; report in eval/results/latest.md
```

### Demo logins (password `Metro@1234`)

| Role | Email |
|---|---|
| Admin | admin@metrodocs.dev |
| Director | director@metrodocs.dev |
| Records clerk | clerk@metrodocs.dev |
| Engineering manager | eng.manager@metrodocs.dev |
| Other managers | ops / mnt / fin / saf / hr `.manager@metrodocs.dev` |

RabbitMQ dashboard: http://localhost:15672 (user `metrodocs`, password `metrodocs`).
MinIO console: http://localhost:9001 (user `metrodocs`, password `metrodocs-secret`).

## Build progress

- [x] Phase 1: Setup and foundation
- [x] Phase 2: Auth service + API gateway
- [x] Phase 3: Document ingest + RabbitMQ topology
- [x] Phase 4: OCR + AI workers
- [x] Phase 5: Read APIs + Socket.io
- [x] Phase 6: Notifier + email import
- [x] Phase 7: Frontend foundation + clerk pages
- [x] Phase 8: Manager, director and admin pages
- [x] Phase 9: Tests + evaluation
- [ ] Phase 10: Docker, CI/CD, deployment
- [ ] Phase 11: README, demo, resume
