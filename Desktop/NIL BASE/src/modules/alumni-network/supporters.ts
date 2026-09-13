import { z } from "zod";
import { db } from "@/lib/database";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { appendTransactionalAudit } from "@/modules/audit/transactional";
import { requireNetworkAccess } from "./access";
import { networkTransaction } from "./queries";
import { idSchema, supporterSchema } from "./validators";

export async function getSupporter(orgId: string, id: string) {
  await requireNetworkAccess(orgId, "read");
  if (!idSchema.safeParse(id).success) throw new NotFoundError("Contact");
  const contact = await db.alumniSupporter.findUnique({
    where: { organizationId_id: { organizationId: orgId, id } },
    include: { preferences: true },
  });
  if (!contact) throw new NotFoundError("Contact");
  return contact;
}

export async function updateSupporter(orgId: string, id: string, version: number, input: unknown) {
  const ctx = await requireNetworkAccess(orgId, "manage");
  const result = supporterSchema.safeParse(input);
  if (
    !idSchema.safeParse(id).success ||
    !z.number().int().nonnegative().safeParse(version).success ||
    !result.success
  ) {
    throw new ValidationError(
      result.success
        ? "Invalid contact revision."
        : result.error.issues.map((i) => i.message).join(" "),
    );
  }
  const v = result.data;
  return networkTransaction(ctx, "manage", async (tx) => {
    const contact = await tx.alumniSupporter.findUnique({
      where: { organizationId_id: { organizationId: orgId, id } },
      include: { preferences: true },
    });
    if (!contact) throw new NotFoundError("Contact");
    if (contact.archivedAt)
      throw new ValidationError("This contact is archived. New coordination is unavailable.");
    if (contact.version !== version)
      throw new ValidationError("This contact changed. Refresh before saving your revision.");
    const count = await tx.alumniProgram.count({
      where: { organizationId: orgId, id: { in: v.preferredProgramIds } },
    });
    if (count !== v.preferredProgramIds.length) throw new NotFoundError("Selected program");
    const consentRecordedAt =
      v.consentNote === contact.consentNote ? contact.consentRecordedAt : new Date();
    const data = {
      name: v.name,
      email: v.email.toLowerCase(),
      kind: v.kind,
      company: v.company ?? null,
      expertise: v.expertise ?? null,
      relationshipNotes: v.relationshipNotes,
      consentNote: v.consentNote,
      consentRecordedAt,
      adultAttestedAt: contact.adultAttestedAt ?? new Date(),
      version: { increment: 1 },
    };
    const changed = await tx.alumniSupporter.updateMany({
      where: { organizationId: orgId, id, version },
      data,
    });
    if (changed.count !== 1)
      throw new ValidationError("This contact changed. Refresh before saving your revision.");
    await tx.alumniPreference.deleteMany({ where: { organizationId: orgId, supporterId: id } });
    await tx.alumniPreference.createMany({
      data: v.preferredProgramIds.map((programId) => ({
        organizationId: orgId,
        supporterId: id,
        programId,
      })),
    });
    await appendTransactionalAudit(tx, {
      orgId,
      actor: { kind: "human", userId: ctx.user.userId },
      entityType: "AlumniSupporter",
      entityId: id,
      action: "alumni.supporter.revised",
      before: {
        version: contact.version,
        programIds: contact.preferences.map((p) => p.programId),
        consentRecordedAt: contact.consentRecordedAt.toISOString(),
        adultAttested: contact.adultAttestedAt !== null,
      },
      after: {
        version: version + 1,
        programIds: v.preferredProgramIds,
        consentRecordedAt: consentRecordedAt.toISOString(),
        adultAttested: true,
      },
      metadata: {
        updatedFields: [
          "name",
          "email",
          "kind",
          "company",
          "expertise",
          "relationshipNotes",
          "consentNote",
          "preferences",
        ],
        verification: "OPERATOR_ATTESTED",
      },
    });
    return { id };
  });
}
