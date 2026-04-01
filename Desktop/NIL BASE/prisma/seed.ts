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
} from "@prisma/client";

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

  const athletePortalUser = await db.user.upsert({
    where: { clerkUserId: "user_nil_base_athlete" },
    update: {
      email: "athlete@nilbase.local",
      name: "NIL Base Athlete",
      mfaEnabled: false,
      activeOrganizationId: organization.id,
    },
    create: {
      clerkUserId: "user_nil_base_athlete",
      email: "athlete@nilbase.local",
      name: "NIL Base Athlete",
      mfaEnabled: false,
      activeOrganizationId: organization.id,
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

  await db.organizationMembership.upsert({
    where: {
      organizationId_userId: {
        organizationId: organization.id,
        userId: athletePortalUser.id,
      },
    },
    update: {
      role: OrganizationRole.ATHLETE,
    },
    create: {
      organizationId: organization.id,
      userId: athletePortalUser.id,
      role: OrganizationRole.ATHLETE,
    },
  });

  const existingAthlete = await db.athlete.findFirst({
    where: {
      organizationId: organization.id,
      firstName: "Arianna",
      lastName: "Cole",
    },
  });

  const athlete =
    existingAthlete ??
    (await db.athlete.create({
      data: {
        organizationId: organization.id,
        firstName: "Arianna",
        lastName: "Cole",
        sport: "Women's Basketball",
        position: "Guard",
        eligibilityStatus: AthleteEligibilityStatus.ACTIVE,
        createdById: adminUser.id,
      },
    }));

  if (athlete.portalUserId !== athletePortalUser.id) {
    await db.athlete.update({
      where: { id: athlete.id },
      data: { portalUserId: athletePortalUser.id },
    });
  }

  const existingDeal = await db.deal.findFirst({
    where: {
      organizationId: organization.id,
      athleteId: athlete.id,
      title: "Fuel Performance Endorsement Renewal",
    },
  });

  const deal =
    existingDeal ??
    (await db.deal.create({
      data: {
        organizationId: organization.id,
        athleteId: athlete.id,
        title: "Fuel Performance Endorsement Renewal",
        category: DealCategory.ASSOCIATED_ENTITY,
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
      `Athlete portal user: ${athletePortalUser.email}`,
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
