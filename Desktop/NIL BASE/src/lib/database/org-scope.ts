/**
 * withOrgScope — produces the organizationId filter required on every org-owned Prisma query.
 *
 * Centralizes the orgId → organizationId field mapping so domain queries do not need to
 * know the Prisma column name directly. Spread into a Prisma `where` clause:
 *
 *   const athletes = await db.athlete.findMany({
 *     where: { ...withOrgScope(orgId), sport: "Football" },
 *   });
 *
 * Every query against an org-owned table MUST include this helper.
 * Omitting it is a tenant-isolation violation and will be caught by integration tests.
 *
 * Throws immediately if orgId is empty — silent fallback to a default org is not permitted.
 */
export function withOrgScope(orgId: string): { organizationId: string } {
  if (!orgId) {
    throw new Error(
      "withOrgScope: orgId is required. Silent fallback to a default org is not permitted.",
    );
  }
  return { organizationId: orgId };
}

/**
 * assertOrgScoped — type-level assertion that orgId is present.
 * Use in guards or tests to verify that a value is a non-empty org ID string.
 */
export function assertOrgScoped(
  orgId: string | undefined | null,
): asserts orgId is string {
  if (!orgId || typeof orgId !== "string") {
    throw new Error(
      "assertOrgScoped: a non-empty org ID is required for this operation.",
    );
  }
}
