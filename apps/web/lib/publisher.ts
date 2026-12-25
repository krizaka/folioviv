import { org } from "@krizaka/org";

import { PRIVACY_OFFICER_EMAIL } from "./privacy-officer";

/**
 * The publisher's legal facts for the legal pages (folioviv#375): read from `@krizaka/org` (the one org JSON), never written in a
 * message. The catalogues carry `{publisher}`, `{city}`, `{region}` and `{privacyEmail}`; a page passes these values to `format`.
 */
export function publisherVars() {
  return {
    publisher: org.company.legalName,
    city: org.company.city,
    region: org.company.region,
    privacyEmail: PRIVACY_OFFICER_EMAIL,
  };
}
