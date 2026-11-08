/**
 * users-and-membership — public module entrypoint.
 *
 * Other modules MUST import only from this file.
 */
export {
  upsertUserFromClerk,
  getMembershipForOrg,
  setMemberRole,
  resolveUserByClerkId,
  resolveUserByEmail,
  resolveUserById,
  listMembershipsForUser,
  updateActiveOrganization,
  syncMembershipFromClerkWebhook,
  removeMembershipFromClerkWebhook,
  deprovisionUserFromClerkWebhook,
  listMembershipsWithClerkUserForOrg,
  resolveOrgByClerkOrgId,
} from "./service";
