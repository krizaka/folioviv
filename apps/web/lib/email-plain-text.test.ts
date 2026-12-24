import { readFileSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";

import { renderEmail } from "@krizaka/email";
import { describe, expect, it } from "vitest";

const MANAGE_URL = "https://dev.folioviv.com/en/s/atelier/service/svc/confirmation?booking=b1";

const atLeast = (version: string, floor: string): boolean => {
  const [v, f] = [version, floor].map((x) => x.split(".").map(Number));
  return v[0] !== f[0] ? v[0] > f[0] : v[1] !== f[1] ? v[1] > f[1] : v[2] >= f[2];
};

/** The installed package.json above a resolved file of `name`. */
const versionAbove = (entry: string, name: string): string => {
  const marker = `node_modules/${name}/`;
  const root = entry.slice(0, entry.lastIndexOf(marker) + marker.length);
  return (JSON.parse(readFileSync(`${root}package.json`, "utf8")) as { version: string }).version;
};

/** The domutils that html-to-text's own htmlparser2 resolves, walked from @krizaka/email down the installed tree. */
const domutilsOfHtmlToText = (): string => {
  const emailRoot = realpathSync(new URL("../node_modules/@krizaka/email", import.meta.url));
  const fromEmail = createRequire(`${emailRoot}/package.json`);
  const fromRender = createRequire(fromEmail.resolve("@react-email/render"));
  const fromHtmlToText = createRequire(fromRender.resolve("html-to-text"));
  const fromParser = createRequire(fromHtmlToText.resolve("htmlparser2"));
  return versionAbove(fromParser.resolve("domutils"), "domutils");
};

describe("the plain text of an e-mail", () => {
  it("the plain text of a real booking receipt renders through html-to-text", async () => {
    const mail = await renderEmail(
      "bookingReceipt",
      {
        brand: "folioviv",
        businessName: "Atelier Lune",
        serviceName: "Coupe",
        when: "Monday 2 November, 10:00",
        who: "Alex",
        where: "12 rue Principale",
        priceLine: "40.00 $ + taxes",
        cancelRule: "Free cancellation up to 24 h before",
        manageUrl: MANAGE_URL,
      },
      { locale: "en" },
    );
    expect(mail.text).toContain("Atelier Lune");
    expect(mail.text).toContain(MANAGE_URL);
    expect(atLeast(domutilsOfHtmlToText(), "4.1.0")).toBe(true);
  });
});
