/**
 * orgs — public module entrypoint.
 *
 * Other modules MUST import only from this file, never from:
 *   service.ts, queries.ts, validators.ts, types.ts, or actions.ts directly.
 */
export {
  createOrg,
  createOrganization,
  findOrganizationForMember,
  inviteMember,
  changeMembershipRole,
  listOrganizationMembers,
  listOrganizationInvitations,
  requireActiveOrganization,
  setActiveOrganizationForUser,
  syncOrgFromClerkWebhook,
  getOrgById,
} from "./service";

export type {
  OrgSummary,
  OrgMemberSummary,
  InvitationSummary,
  ActiveOrgContext,
  CreateOrgInput,
  InviteMemberInput,
  ChangeMembershipRoleInput,
  SetActiveOrgInput,
  OrgType,
} from "./types";
