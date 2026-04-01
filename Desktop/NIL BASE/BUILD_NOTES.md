# Build Notes

## Root Cause

Build instability came from two Windows-specific lock points:

1. `.next/trace` sometimes remained locked and caused `next build` `EPERM` errors.
2. `prisma generate` attempted to overwrite `src/generated/prisma/query_engine-windows.dll.node`,
   which remained locked and failed with `EPERM` rename errors.

The second issue was amplified by using a custom Prisma client output directory inside the repo.

## Fix Applied

- Switched Prisma client imports to `@prisma/client` (default generated location).
- Removed custom Prisma generator output path from `prisma/schema.prisma`.
- Changed Next build output to use `NEXT_BUILD_DIR` (set by build/start scripts).
- Simplified build script to `next build` (no forced Prisma regeneration during build).
- Added lock-safe build/start scripts:
  - `scripts/run-next-build.mjs`
  - `scripts/run-next-start.mjs`
- Added `build:clean` with best-effort cleanup script: `scripts/clean-build.mjs`.
- Updated typecheck script to disable incremental cache for reproducible checks:
  `tsc --noEmit --incremental false`.

## Local Clean-Build Commands

```bash
npm ci
npm run db:generate
npm run typecheck
npm run lint
npm run test
npm run build:clean
```

If `npm run db:generate` fails on Windows with `EPERM` on
`node_modules/.prisma/client/query_engine-windows.dll.node`, a local Node process is still
holding the Prisma engine file. Stop local app/worker/test processes and rerun.

If you only need a normal build:

```bash
npm run build
```

## CI / Deployment Implications

- Railway `npm ci` installs `@prisma/client` and Prisma tooling in a clean environment.
- `build` no longer depends on local `.env.local` shell wrapping for Prisma generation.
- Migrations remain explicit via release command (`npm run db:migrate:deploy`).
- Build output now uses timestamped `.next-build-*` folders to avoid stale lock collisions.
- `.next-build-dir` records the active output directory and is consumed by `npm run start`.
