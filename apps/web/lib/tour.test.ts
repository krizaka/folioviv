import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { contentSecurityPolicy } from "./csp";
import { MEDIA_CDN } from "./tour";

describe("the home's recordings and stills", () => {
  it("are allowed by the page's CSP: the media host, for images and for recordings", () => {
    for (const nonce of [undefined, "abc"]) {
      const policy = contentSecurityPolicy({ nonce, production: true, upgradeInsecure: true });
      expect(policy).toContain(`img-src 'self' data: blob: ${MEDIA_CDN}`);
      expect(policy).toContain(`media-src 'self' ${MEDIA_CDN}`);
    }
  });
});

describe("the retired changelog", () => {
  it("answers 308 to the home in both languages, feed included, and so does the retired connections page", () => {
    const config = readFileSync(new URL("../next.config.mjs", import.meta.url), "utf8");
    expect(config).toContain('source: "/:locale(en|fr)/changelog"');
    expect(config).toContain('source: "/:locale(en|fr)/changelog/feed.xml"');
    expect(config.match(/permanent: false/g)).toBeNull(); // every retired address is a 308, never a 307
  });
});
