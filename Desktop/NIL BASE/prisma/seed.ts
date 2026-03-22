/**
 * Database seed entrypoint.
 *
 * Run with: npm run db:seed
 *
 * Seed data is for local development only.
 * Never commit production data or real credentials in this file.
 *
 * Keeps the local dataset intentionally small and repeatable.
 */
import {
  AthleteEligibilityStatus,
  DealCategory,
  DealSourceTag,
  DealStatus,
  OrganizationRole,
  OrganizationType,
  PrismaClient,
} from "../src/generated/prisma";

const db = new PrismaClient();

async function main() {
  const organization = await db.organization.upsert({
    where: { clerkOrgId: "org_nil_base_dev" },
    update: {
      name: "NIL Base Demo Org",
      type: OrganizationType.AGENCY,
    },
    create: {
      clerkOrgId: "org_nil_base_dev",
      name: "NIL Base Demo Org",
      type: OrganizationType.AGENCY,
    },
  });

  const adminUser = await db.user.upsert({
    where: { clerkUserId: "user_nil_base_admin" },
    update: {
      email: "admin@nilbase.local",
      name: "NIL Base Admin",
      mfaEnabled: false,
    },
    create: {
      clerkUserId: "user_nil_base_admin",
      email: "admin@nilbase.local",
      name: "NIL Base Admin",
      mfaEnabled: false,
    },
  });

  await db.organizationMembership.upsert({
    where: {
      organizationId_userId: {
        organizationId: organization.id,
        userId: adminUser.id,
      },
    },
    update: {
      role: OrganizationRole.OWNER,
    },
    create: {
      organizationId: organization.id,
      userId: adminUser.id,
      role: OrganizationRole.OWNER,
    },
  });

  const existingAthlete = await db.athlete.findFirst({
    where: {
      organizationId: organization.id,
      firstName: "Jordan",
      lastName: "Cole",
    },
  });

  const athlete =
    existingAthlete ??
    (await db.athlete.create({
      data: {
        organizationId: organization.id,
        firstName: "Jordan",
        lastName: "Cole",
        sport: "Football",
        position: "WR",
        eligibilityStatus: AthleteEligibilityStatus.ACTIVE,
        createdById: adminUser.id,
      },
    }));

  const existingDeal = await db.deal.findFirst({
    where: {
      organizationId: organization.id,
      athleteId: athlete.id,
      title: "Demo NIL Intake",
    },
  });

  const deal =
    existingDeal ??
    (await db.deal.create({
      data: {
        organizationId: organization.id,
        athleteId: athlete.id,
        title: "Demo NIL Intake",
        category: DealCategory.OTHER,
        status: DealStatus.DRAFT,
        sourceTag: DealSourceTag.MANUAL,
        createdById: adminUser.id,
      },
    }));

  console.log(
    [
      "Seed complete.",
      `Organization: ${organization.name}`,
      `Admin user: ${adminUser.email}`,
      `Athlete: ${athlete.firstName} ${athlete.lastName}`,
      `Draft deal: ${deal.title}`,
    ].join("\n"),
  );
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(() => {
    void db.$disconnect();
  });
