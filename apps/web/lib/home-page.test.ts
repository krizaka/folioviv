import { org } from "@krizaka/org";
import { describe, expect, it } from "vitest";

import en from "@/messages/site/en.json";
import fr from "@/messages/site/fr.json";

import { guestConfirm } from "./guest-booking";
import { homeFooter, homeWords } from "./home-page";

const sentences = (node: unknown): string[] => {
  if (typeof node === "string") {
    return [node];
  }
  return node && typeof node === "object" ? Object.values(node).flatMap(sentences) : [];
};

describe("the home's footer", () => {
  it("the footer names the publisher and links no code", () => {
    for (const [locale, privacy] of [
      ["fr", "Confidentialité"],
      ["en", "Privacy"],
    ] as const) {
      const { columns, legal, social } = homeFooter(locale);
      expect(columns.map((c) => c.links.map((l) => l.href))).toEqual([
        ["#essayer", "#heures", "#limites"],
        [`https://www.krizaka.com/${locale}/contact?topic=folioviv&source=home`, "https://www.krizaka.com"],
      ]);
      expect(legal).toMatchObject({ legalName: org.company.legalName, city: org.company.city });
      expect(legal.neq).toBeUndefined();
      expect(legal.showVersion).toBe(false);
      expect(legal.links).toEqual([{ label: privacy, href: `/${locale}/privacy` }]);
      expect(social).toEqual([]);
      expect(JSON.stringify([columns, legal])).not.toMatch(/github|licen[cs]e|v\d+\.\d+/i);
    }
  });
});

describe("the home's words", () => {
  it("the catalogue names the product by its placeholder, the page by its commercial name", () => {
    for (const locale of ["fr", "en"] as const) {
      expect(JSON.stringify({ fr, en }[locale])).not.toMatch(/Folioviv/);
      expect(homeWords(locale).bar.nav).toBe("Folioviv");
      expect(sentences(homeWords(locale)).filter((s) => /\{(?!(count|time|day)\})/.test(s))).toEqual([]);
    }
  });

  it("speaks with « vous », and promises no date, no price, no compliance and no tax work", () => {
    expect(sentences(fr).filter((s) => /(?<!\p{L})(tu|ton|ta|tes|toi)(?!\p{L})/iu.test(s))).toEqual([]);
    for (const s of [...sentences(fr), ...sentences(en)]) {
      expect(s).not.toMatch(/bientôt|\bsoon\b(?! as)|prochainement|conform|complian|open source/i);
      expect(s).not.toMatch(/\d\s?\$|\$\s?\d|TPS|TVQ|GST|QST|\btax/i);
      expect(s).not.toMatch(/intelligen|magi(c|que)|—/i);
    }
  });

  it("says « IA » only to say that a picture of our films was generated", () => {
    for (const locale of ["fr", "en"] as const) {
      const { hero, study } = homeWords(locale);
      const said = sentences(homeWords(locale)).filter((s) => /\bIA\b|\bAI\b|AI-/i.test(s));
      expect([...said].sort()).toEqual([hero.credit, study.credit].sort());
      for (const credit of said) {
        expect(credit).toMatch(/générées? par IA|AI-generated/);
      }
    }
  });

  it("promises no erasure and no deletion", () => {
    for (const s of [...sentences(fr), ...sentences(en)]) {
      expect(s).not.toMatch(/effac|supprim|eras(e|ing|ure)|delet/i);
    }
  });

  it("the length of the code it announces is the one the booking accepts", () => {
    for (const [locale, said] of [
      ["fr", /code à (\d+) chiffres/],
      ["en", /(\d+)-digit code/],
    ] as const) {
      const digits = Number(said.exec(homeWords(locale).hours.facts[0]!.details)?.[1]);
      const accepts = (length: number) => guestConfirm.shape.code.safeParse("1".repeat(length)).success;
      expect([digits - 1, digits, digits + 1].map(accepts), locale).toEqual([false, true, false]);
    }
  });
});
