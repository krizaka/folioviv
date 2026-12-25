import { describe, expect, it } from "vitest";

import { homeWords } from "./home-page";
import { getDictionary, LOCALES } from "./i18n";

// The org's `public-no-amount` rule (krizaka-internal#2635, founder 2026-11-03): no money amount, no « à partir de », no « sur devis » in
// the public words. Demo amounts of the product's own figures are data on a demo shop, never a sentence of the catalogues.
const AMOUNT = /\d\s?\$|\$\s?\d|\d\s?€|\b(?:CAD|USD)\b|à partir de\s+\d|starting at\s+\d|sur devis|on request/i;
/** The catalogue branches a visitor reads without an account; the home has its own catalogue, and the pricing page shows `pricing.access` only. */
const PUBLIC = ["meta", "chrome", "stage", "landing", "docs", "download", "privacy", "terms", "explore"] as const;

/** The leaves of a catalogue branch that show an amount: `path: text`. */
function amounts(node: unknown, path: string): string[] {
  if (typeof node === "string") {
    return AMOUNT.test(node) ? [`${path}: ${node}`] : [];
  }
  if (node && typeof node === "object") {
    return Object.entries(node).flatMap(([key, value]) => amounts(value, `${path}.${key}`));
  }
  return [];
}

describe("no money amount in the public words", () => {
  it("sees an amount when one is planted", () => {
    expect(amounts({ a: { b: "Dès 120 $ par mois" }, c: "free" }, "x")).toEqual(["x.a.b: Dès 120 $ par mois"]);
    expect(amounts({ a: "À partir de 10" }, "x")).toEqual(["x.a: À partir de 10"]);
  });

  it.each(LOCALES)("%s: the home and the public catalogues hold none", (locale) => {
    const dictionary = getDictionary(locale);
    for (const key of PUBLIC) {
      expect(dictionary[key], `${key} is a branch of the catalogue`).toBeTypeOf("object");
      expect(amounts(dictionary[key], key)).toEqual([]);
    }
    expect(amounts(dictionary.pricing.access, "pricing.access")).toEqual([]);
    expect(amounts(homeWords(locale), "home")).toEqual([]);
  });
});
