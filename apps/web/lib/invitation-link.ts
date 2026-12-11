/** The link of an invitation, on the public address of the deployment — never on the Host of the request, which a caller chooses. */
export const invitationLink = (token: string, appUrl: string): string =>
  `${new URL(appUrl).origin}/fr/accept-invite?token=${encodeURIComponent(token)}`;
