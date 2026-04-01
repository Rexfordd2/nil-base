# NIL Base Deployment (Railway)

## Order of Operations

1. **Set production env vars** for both web and worker services.
2. **Run local gates**:
   ```bash
   npm ci
   npm run db:generate
   npm run typecheck
   npm run lint
   npm run test
   npm run build:clean
   ```
3. **Push deploy branch** (or main branch if wired):
   ```bash
   git push origin main
   ```
4. **Railway web release command** runs:
   ```bash
   npm run db:migrate:deploy
   ```
5. **Web service boot**:
   - Build: `npm ci && npm run db:generate && npm run build`
   - Start: `npm run start`
6. **Worker service boot**:
   - Build: `npm ci && npm run db:generate`
   - Start: `npm run worker`
7. **Validate health + smoke tests**:
   - `GET /api/health`
   - Sign in, open `/dashboard/athletes`, run intake, verify portal tasks.

## Railway Service Configuration

### Web
- Build command: `npm ci && npm run db:generate && npm run build`
- Start command: `npm run start`
- Health check path: `/api/health`
- Release command: `npm run db:migrate:deploy`

### Worker
- Build command: `npm ci && npm run db:generate`
- Start command: `npm run worker`

## Build Artifact Note

- Build output directory is dynamic (`.next-build-<timestamp>`).
- `npm run build` writes the chosen directory to `.next-build-dir`.
- `npm run start` reads `.next-build-dir` and starts the matching build output.

## Manual Setup Items
- Clerk production instance + webhook endpoint and secret
- S3 bucket/R2 bucket with read/write credentials
- Custom domain DNS + SSL (if using a branded domain)
- Railway environment variable synchronization between web and worker

## Post-Deploy Verification

```bash
curl https://<your-domain>/api/health
```

Expected:
- HTTP 200
- `{"status":"ok","db":"up","timestamp":"..."}`

If non-200:
- check env vars
- check Postgres connectivity
- check release migration logs
- rollback to last healthy deployment
