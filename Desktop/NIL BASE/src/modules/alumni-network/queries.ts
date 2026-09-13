import type { Prisma } from "@prisma/client";
import { db } from "@/lib/database";
import { ForbiddenError, NotFoundError } from "@/lib/errors";
import type { ResolvedOrgContext } from "@/lib/auth/types";
import { canUseNetwork } from "./access";
import type { NetworkPermission } from "./catalog";

/** Recheck current membership inside serializable writes; never trust a posted role. */
export async function networkTransaction<T>(
  ctx: ResolvedOrgContext,
  permission: NetworkPermission,
  work: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  return db.$transaction(
    async (tx) => {
      const membership = await tx.organizationMembership.findUnique({
        where: { organizationId_userId: { organizationId: ctx.orgId, userId: ctx.user.userId } },
      });
      if (!membership || !canUseNetwork(membership.role, permission)) throw new ForbiddenError();
      return work(tx);
    },
    { isolationLevel: "Serializable" },
  );
}

export async function findNetworkOpportunity(
  tx: Prisma.TransactionClient,
  orgId: string,
  id: string,
) {
  const row = await tx.alumniOpportunity.findFirst({
    where: { id, organizationId: orgId },
    include: { program: true, supporter: true, deal: { select: { id: true, athleteId: true } } },
  });
  if (!row) throw new NotFoundError("Opportunity");
  return row;
}

export async function readNetworkDirectory(orgId: string) {
  const [programs, supporters] = await Promise.all([
    db.alumniProgram.findMany({
      where: { organizationId: orgId },
      orderBy: [{ institution: "asc" }, { sport: "asc" }],
      take: 500,
    }),
    db.alumniSupporter.findMany({
      where: { organizationId: orgId, archivedAt: null },
      include: {
        preferences: {
          where: { organizationId: orgId },
          include: { program: { select: { id: true, name: true } } },
        },
      },
      orderBy: { name: "asc" },
      take: 500,
    }),
  ]);
  return { programs, supporters };
}
