import { org } from "@krizaka/org";
import { describe, expect, it } from "vitest";

import { homeWords } from "./home-page";

// The org's `product-status-word` rule (krizaka-internal#2635): one public status per product, the same word everywhere. The status is
// the organisation registry's (`@krizaka/org`), the one krizaka.com reads; the home says who may come in after its word.
const WORD: Partial<Record<(typeof org.products)[number]["status"], { fr: string; en: string }>> = {
  development: { fr: "En développement", en: "In development" },
  paused: { fr: "En pause", en: "Paused" },
};

describe("the product's public status word", () => {
  it.each(["fr", "en"] as const)(
    "%s: the home opens the state of its access with the word of the registry's status",
    (locale) => {
      const status = org.products.find((product) => product.id === "folioviv")?.status;
      const word = status && WORD[status]?.[locale];
      expect(word, `no public word for the status ${status}`).toBeTruthy();
      for (const state of Object.values(homeWords(locale).state)) {
        expect(state.startsWith(`${word}, `)).toBe(true);
      }
    },
  );
});
