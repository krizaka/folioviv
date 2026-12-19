import { expect, it } from "vitest";

import { invitationLink } from "./invitation-link";

it("builds the link on the public address, whatever Host the request carried", () => {
  const link = invitationLink("tok123", "https://app.folioviv.test");
  expect(link).toBe("https://app.folioviv.test/fr/accept-invite?token=tok123");
});

it("encodes the token", () => {
  expect(invitationLink("a b&c", "https://app.folioviv.test")).toBe(
    "https://app.folioviv.test/fr/accept-invite?token=a%20b%26c",
  );
});
