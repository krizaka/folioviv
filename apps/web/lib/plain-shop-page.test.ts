import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { bindProduct } from "@/lib/brand";
import enRaw from "@/messages/en.json";
import frRaw from "@/messages/fr.json";

const en = bindProduct(enRaw);
const fr = bindProduct(frRaw);

const read = (path: string) => readFileSync(join(__dirname, "..", path), "utf8");

/** The plain product surface (krizaka/folioviv#161, #142): no mono uppercase eyebrow above a heading on the shop page, its journey or the offer. */
describe("the public shop page and its booking journey carry no eyebrow", () => {
  const files = [
    "components/shop/ShopPageView.tsx",
    "components/journey/JourneyFrame.tsx",
    "app/[locale]/s/[slug]/(public)/service/[id]/page.tsx",
    "app/[locale]/s/[slug]/(public)/service/[id]/slots/page.tsx",
    "app/[locale]/s/[slug]/service/[id]/confirmation/page.tsx",
    "components/home/FounderOffer.tsx",
  ];
  for (const file of files) it(`${file}`, () => expect(read(file)).not.toMatch(/eyebrow/i));

  it("has no unused eyebrow messages left", () => {
    expect((en.landing.founder as Record<string, unknown>).eyebrow).toBeUndefined();
    expect((fr.landing.founder as Record<string, unknown>).eyebrow).toBeUndefined();
    expect((en.console.shopPage as Record<string, unknown>).by).toBeUndefined();
    expect((fr.console.shopPage as Record<string, unknown>).by).toBeUndefined();
  });
});

/** The unused wall component is gone (krizaka-internal#8264): the shop page draws the `wall` and `tv` sections from `@krizaka/ui` and `ShopVideoTv`. */
describe("the dead wall component stays deleted", () => {
  // The name is joined so this file does not hold the word it forbids.
  const deadFile = `components/shop/${["Community", "Wall"].join("")}.tsx`;
  it("is absent", () => expect(existsSync(join(__dirname, "..", deadFile))).toBe(false));
});
