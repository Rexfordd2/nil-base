import { db } from "@/lib/database";
import { requireNetworkAccess } from "./access";
import { LANE_KEYS, LANE_KINDS } from "./catalog";

/** Small operational counts and a next-action queue; no projected financial value. */
export async function getNetworkOverview(orgId: string) {
  await requireNetworkAccess(orgId, "read");
  const scope = { organizationId: orgId };
  const active = { ...scope, supporter: { archivedAt: null }, status: { not: "CLOSED" } };
  return db.$transaction(async (tx) => {
    const programs = await tx.alumniProgram.count({ where: scope });
    const contacts = await tx.alumniSupporter.count({ where: { ...scope, archivedAt: null } });
    const attestationsNeeded = await tx.alumniSupporter.count({ where: { ...scope, archivedAt: null, adultAttestedAt: null } });
    const statuses = await tx.alumniOpportunity.groupBy({ by: ["status"], orderBy: { status: "asc" }, where: active, _count: { _all: true } });
    const kinds = await tx.alumniOpportunity.groupBy({ by: ["kind"], orderBy: { kind: "asc" }, where: active, _count: { _all: true } });
    const outcomes = await tx.alumniActivity.groupBy({ by: ["kind"], orderBy: { kind: "asc" }, where: { ...scope, kind: { in: ["INTERVIEW", "PLACEMENT", "MENTOR_SESSION", "PLEDGE", "RECEIPT_RECORDED", "DELIVERED"] } }, _count: { _all: true } });
    const queue = await tx.alumniOpportunity.findMany({ where: { ...active, status: { in: ["REVIEW", "NEEDS_INFO"] } }, select: { id: true, title: true, status: true, kind: true, updatedAt: true, program: { select: { name: true, sport: true } }, supporter: { select: { name: true } } }, orderBy: [{ updatedAt: "asc" }, { id: "asc" }], take: 6 });
  const statusCounts = Object.fromEntries(statuses.map((s) => [s.status, s._count._all]));
  const outcomeCounts = Object.fromEntries(outcomes.map((o) => [o.kind, o._count._all]));
  return {
    programs,
    contacts,
    attestationsNeeded,
    statusCounts,
    outcomeCounts,
    lanes: LANE_KEYS.map((key) => ({
      key,
      count: kinds
        .filter((k) => (LANE_KINDS[key] as readonly string[]).includes(k.kind))
        .reduce((n, k) => n + k._count._all, 0),
    })),
    queue: queue.map((o) => ({ ...o, updatedAt: o.updatedAt.toISOString() })),
  };
  }, { isolationLevel: "RepeatableRead" });
}
export type NetworkOverview = Awaited<ReturnType<typeof getNetworkOverview>>;
