// Better Auth's endpoints a browser can call, and what keeps each one safe. endpoints.test.ts
// compares this list with the real setup, so an endpoint, or an input naming whom it acts on, that
// a new version or plugin brings is looked at before it ships. Read the endpoint's code in
// `node_modules/better-auth` before adding a line; one the app doesn't use goes in `disabledPaths`.

export type ReachableEndpoint = {
  /** Its inputs that name an organization, a person or a role ("*": it takes fields of any name). */
  names: string[];
  /** What decides who may call it, and on what. */
  check: string;
};

const coreEndpoints: Record<string, ReachableEndpoint> = {
  // Signing in and up: open to anyone, limited per IP address by Better Auth's rate limiter.
  "/sign-in/email": { names: ["email"], check: "the password" },
  "/sign-in/magic-link": { names: ["*", "email"], check: "the link goes to the address" },
  "/sign-in/social": { names: ["*", "email", "user"], check: "the provider" },
  "/sign-up/email": {
    names: ["*", "email"],
    check: "the address is confirmed first; Better Auth refuses fields that aren't `input`",
  },
  "/callback/:id": { names: ["user"], check: "the state and code the provider returns" },
  "/magic-link/verify": { names: [], check: "the link's token" },
  "/verify-email": { names: [], check: "the link's token" },
  "/request-password-reset": { names: ["email"], check: "the link goes to the address" },
  "/reset-password": { names: [], check: "the link's token" },
  "/reset-password/:token": { names: [], check: "the link's token" },

  // The signed-in person's own account and session.
  "/get-session": { names: [], check: "the session" },
  "/sign-out": { names: [], check: "the session" },
  "/change-password": { names: [], check: "the current password" },
  "/update-user": {
    names: ["*"],
    check: "the person's own record; Better Auth refuses fields that aren't `input`",
  },
  "/delete-user": {
    names: [],
    check:
      "the password (`accountDeletionPlugin`), or a recent sign-in without one, then `beforeDelete`",
  },
  "/delete-user/callback": {
    names: [],
    check: "the session and a link's token; the app sends no such link",
  },

  // Organizations. The three that give, change or take away a role pass checkMemberRequest()
  // (../internal/member-rules.ts); e2e/auth-parity.spec.ts tries to get round it.
  "/organization/invite-member": {
    names: ["email", "organizationId", "role", "teamId"],
    check: "checkMemberRequest(); teams are off",
  },
  "/organization/update-member-role": {
    names: ["memberId", "organizationId", "role"],
    check: "checkMemberRequest()",
  },
  "/organization/remove-member": {
    names: ["memberIdOrEmail", "organizationId"],
    check: "checkMemberRequest()",
  },
  "/organization/cancel-invitation": {
    names: ["invitationId"],
    check: "`invitation: cancel` in the invitation's organization",
  },
  "/organization/accept-invitation": {
    names: ["invitationId"],
    check: "the invited address, confirmed, then `beforeAcceptInvitation`",
  },
  "/organization/reject-invitation": {
    names: ["invitationId"],
    check: "the invited address, confirmed",
  },
  "/organization/get-invitation": { names: ["id"], check: "the invited address, confirmed" },
  "/organization/create": {
    names: ["*", "keepCurrentActiveOrganization", "slug", "userId"],
    check: "the session; `userId` counts only when server code calls it without one",
  },
  "/organization/update": {
    names: ["*", "organizationId", "slug"],
    check: "`organization: update` in the organization it changes",
  },
  "/organization/set-active": {
    names: ["organizationId", "organizationSlug"],
    check: "being a member; requireOrg() checks again on every request",
  },
  "/organization/leave": { names: ["organizationId"], check: "their own membership" },
  "/organization/list": { names: [], check: "their own memberships" },
  "/organization/get-active-member": { names: [], check: "their own membership" },

  // Nothing to protect.
  "/ok": { names: [], check: "says the server is up" },
  "/error": { names: [], check: "shows an error code" },
};

/** One list for the endpoints in ../server.ts, and one for each auth module that adds some. */
export const reachableEndpoints: Record<string, ReachableEndpoint>[] = [coreEndpoints];
