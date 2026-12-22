import { describe, expect, it } from "vitest";

import { getDictionary } from "./i18n";

// The org's `public-no-amount` rule (krizaka-internal#2635, founder 2026-11-03): no money amount, no « à partir de », no « sur devis » in
// the public words. Demo amounts of the product's own figures are data on a demo shop, never a sentence of the catalogues.
const AMOUNT = /\d\s?\$|\$\s?\d|\d\s?€|\b(?:CAD|USD)\b|à partir de\s+\d|starting at\s+\d|sur devis|on request/i;
const PUBLIC = ["landing", "site", "legal", "privacy", "terms", "explore", "shopPage"] as const;

/** The leaves of a catalogue branch that show an amount: `path: text`. */
function amounts(node: unknown, path: string, out: string[]): string[] {
  if (typeof node === "string") {
    if (AMOUNT.test(node)) out.push(`${path}: ${node}`);
  } else if (node && typeof node === "object") {
    for (const [key, value] of Object.entries(node)) amounts(value, `${path}.${key}`, out);
  }
  return out;
}

describe("no money amount in the public words", () => {
  it("sees an amount when one is planted", () => {
    expect(amounts({ a: { b: "Dès 120 $ par mois" }, c: "free" }, "x", [])).toEqual(["x.a.b: Dès 120 $ par mois"]);
    expect(amounts({ a: "À partir de 10" }, "x", [])).toEqual(["x.a: À partir de 10"]);
  });

  it.each(["en", "fr"] as const)("%s: the public catalogues hold none", (locale) => {
    const dictionary = getDictionary(locale) as Record<string, unknown>;
    for (const key of PUBLIC) expect(amounts(dictionary[key], key, [])).toEqual([]);
  });
});
