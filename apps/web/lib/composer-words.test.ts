import { SECTION_DEFINITIONS } from "@krizaka/ui/shop";
import { defaultShopComposerMessages } from "@krizaka/ui/shop-composer";
import { describe, expect, it } from "vitest";

import en from "@/messages/en.json";
import fr from "@/messages/fr.json";

// @krizaka/ui 5.15.0 brought new drawings of the shop page's sections: without a word the composer shows the owner the code's own id (« next »).
describe("the words of the shop page's composer (krizaka-internal#8353)", () => {
  const drawings = SECTION_DEFINITIONS.flatMap(({ type, variants }) => variants.map((variant) => `${type}.${variant}`));
  const settings = [...new Set(SECTION_DEFINITIONS.flatMap((d) => Object.keys(d.settings.shape)))];

  it.each([
    ["en", en],
    ["fr", fr],
  ] as const)("name every drawing of every section, in %s", (_locale, messages) => {
    const words: Record<string, string> = messages.console.composer.variantNames;
    expect(drawings.length).toBeGreaterThan(30);
    expect(drawings.filter((drawing) => !words[drawing])).toEqual([]);
  });

  it.each([
    ["en", en],
    ["fr", fr],
  ] as const)("name every setting the composer offers, in %s", (_locale, messages) => {
    const words: Record<string, string> = messages.console.composer.settingNames;
    expect(settings).toContain("included");
    expect(settings.filter((setting) => !words[setting])).toEqual([]);
  });

  it.each([
    ["en", en],
    ["fr", fr],
  ] as const)("hold every word the composer reads, in %s", (_locale, messages) => {
    // « Start from » is an offer, not a missing word: the composer leaves it out when it has no words (ShopComposerMessages).
    const read = Object.keys(defaultShopComposerMessages).filter((word) => word !== "startFrom");
    const words: Record<string, unknown> = messages.console.composer;
    expect(read).toContain("lookApplied");
    expect(read.filter((word) => !words[word])).toEqual([]);
  });
});
