# Gate B task — authenticated NIL Base

Status: not started. Do not apply this task under the Gate A demo approval.

Gate A was approved and then rolled back on November 7, 2026. `https://nilbase.io` is production deployment `dpl_c9YDWNRA9MqCLUDAZHQx7oxzJ7AS`. The interactive demo candidate `dpl_BPXExMwmiYvZHUChPiuXWh8SDZnD` from SHA `fb91086e0bc4175e6a772ee35867b0475f7d04b2` is not the public site. Its root page returns 500 because it calls Clerk before a demo-mode marketing render. Fix and re-approve that demo release separately. Do not combine it with this task.

## Goal

Release real authenticated NIL Base persistence, guardian access, compliance operations, and organization workflows.

## Required before any production change

1. Repair and re-release the public demo only if the founder still wants that milestone first.
2. Take a backup of the production database and confirm it is the intended Railway database.
3. Repeat the two-organization proof against a copy of production data. The local proof on an empty database is not sufficient.
4. Approve `prisma migrate deploy` for the existing six migrations, including `20261107181500_family_pathway_and_clearance`.
5. Keep current deal status values. Do not run `prisma migrate reset`.
6. Use real Clerk and storage credentials only for this authenticated release. Do not reuse the demo placeholders.
7. Keep an immediate rollback to `dpl_c9YDWNRA9MqCLUDAZHQx7oxzJ7AS`, or to a newer known-good deployment if one has replaced it.
8. Obtain a new founder approval that names the exact SHA. The November 7 Gate A approval does not authorize this work.

## Explicitly out of scope until that approval

- Production database migrations
- Authenticated organization, athlete, deal, guardian, or compliance routes on `nilbase.io`
- Payments, NIL Go submission, and new external integrations
- Merging `cursor/functional-demo-20261107` into `main`
