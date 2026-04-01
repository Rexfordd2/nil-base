# Release Checklist

## 1) Required Environment Variables
- `DATABASE_URL`
- `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`
- `CLERK_SECRET_KEY`
- `CLERK_WEBHOOK_SECRET`
- `NEXT_PUBLIC_APP_URL`
- `S3_BUCKET`
- `S3_REGION`
- `AWS_ACCESS_KEY_ID`
- `AWS_SECRET_ACCESS_KEY`

## 2) Recommended Environment Variables
- `S3_ENDPOINT` (required for non-AWS providers)
- `OPENAI_API_KEY` or `ANTHROPIC_API_KEY` for worker AI jobs

## 3) Pre-Deploy Commands (local)
```bash
npm ci
npm run db:generate
npm run typecheck
npm run lint
npm run test
npm run build:clean
```

## 4) Migration Commands
```bash
npm run db:generate
npm run db:migrate:deploy
```

## 5) Seed Command (optional; non-production only)
```bash
npm run db:seed
```

## 6) Deploy Commands / Service Settings
- Web build command: `npm ci && npm run db:generate && npm run build`
- Web start command: `npm run start`
- Web release command: `npm run db:migrate:deploy`
- Web health endpoint: `/api/health`
- Worker build command: `npm ci && npm run db:generate`
- Worker start command: `npm run worker`

## 7) Post-Deploy Smoke Tests
- `GET /api/health` returns `200` and `{ "status": "ok", "db": "up" }`.
- Sign in as operator and load `/dashboard/athletes`.
- Create athlete, create deal, verify deal detail opens.
- Run intake flow at `/dashboard/intake` and confirm redirect to created deal.
- Confirm `/dashboard/notifications` loads and can mark notification as read.
- Sign in as athlete-linked user and verify `/portal` and `/portal/tasks`.
- Confirm worker starts and registers handlers (`document.extract`, `packet.ai-summary`).

## 8) Launch Guardrails
- Keep launch navigation focused on live wedge flows.
- Keep deferred/private-beta surfaces clearly labeled or hidden.
- Do not market this as a generic athlete app or AI wrapper.

## 9) Build Stability Notes
- Next build output is written to a timestamped `.next-build-*` directory.
- `.next-build-dir` stores the active build directory used by `npm run start`.
- If local Windows lock files appear, `npm run build:clean` remains the canonical clean build path.
- If `db:generate` hits Prisma engine `EPERM` locally, stop local Node processes and retry.
