/**
 * Database adapter — exposes the Prisma client singleton and org-scope helpers.
 *
 * Rules:
 * - Business modules import `db` from here, never from @prisma/client directly.
 * - This is the ONLY place the PrismaClient is instantiated.
 * - Every query against an org-owned table MUST use `withOrgScope(orgId)`.
 * - If the ORM is ever replaced, only this file changes.
 *
 * Usage:
 *   import { db, withOrgScope } from "@/lib/database";
 *   const deal = await db.deal.findFirst({ where: { id, ...withOrgScope(orgId) } });
 */
export { db } from "./client";
export { withOrgScope, assertOrgScoped } from "./org-scope";
export { writeClient } from "./writes";
export type { WriteClient } from "./writes";