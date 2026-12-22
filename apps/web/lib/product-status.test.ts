import { describe, expect, it } from "vitest";

import { homeStatus } from "./home-status";
import { getDictionary } from "./i18n";

// The org's `product-status-word` rule (krizaka-internal#2635, meeting 6 of 2026-11-05): one public status for the product, the same word
// as krizaka.com shows. Folioviv is « En pause » (« Paused »); the home says it from `homeStatus()`, never a word of its own.
describe("the product's public status word", () => {
  it("is paused", () => {
    expect(homeStatus()).toBe("paused");
  });

  it("says « En pause » in French and « Paused » in English, first on the line", () => {
    expect(getDictionary("fr").landing.status[homeStatus()]).toMatch(/^En pause\b/);
    expect(getDictionary("en").landing.status[homeStatus()]).toMatch(/^Paused\b/);
  });
});
