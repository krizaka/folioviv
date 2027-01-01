import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { bindProduct } from "@/lib/brand";
import enRaw from "@/messages/en.json";
import frRaw from "@/messages/fr.json";

import { contentSecurityPolicy } from "./csp";
import { homeWords } from "./home-page";
import { llmsText } from "./seo";

const en = bindProduct(enRaw);
const fr = bindProduct(frRaw);

const ROOT = join(__dirname, "..");
const read = (path: string) => readFileSync(join(ROOT, path), "utf8");

const words = (node: unknown): string[] =>
  typeof node === "string" ? [node] : node && typeof node === "object" ? Object.values(node).flatMap(words) : [];

/** The files that draw the home. */
const HOME_FILES = [
  "app/[locale]/page.tsx",
  "lib/home-page.ts",
  ...readdirSync(join(ROOT, "components/home"))
    // The founder offer and the neighbourhood feed are mounted by no page.
    .filter((name) => name.endsWith(".tsx") && !/\.test\.|^(FounderOffer|NeighbourhoodFeed)/.test(name))
    .map((name) => `components/home/${name}`),
];

describe("the home is short and concrete", () => {
  it("holds no words and types no product's name: the catalogue says them", () => {
    expect(HOME_FILES.length).toBeGreaterThan(5);
    for (const file of HOME_FILES) {
      const code = read(file).replaceAll(/\/\*[^]*?\*\/|\/\/.*/g, "");
      expect(code, file).not.toMatch(/Folioviv|Sovkora|Verikora/);
      expect(code, file).not.toMatch(/locale === "(fr|en)"/);
    }
  });

  it("opens no door of its own: it reads no session, no database, no access setting and no build target", () => {
    for (const file of HOME_FILES) {
      expect(read(file), file).not.toMatch(
        /@\/lib\/(access|session|db|env|settings|build-target)|@folioviv\/db|APP_ACCESS|cookies\(|headers\(/,
      );
    }
  });

  it("carries no filler: no eyebrow, figures band, mascot, comparison, FAQ, changelog or closing panel", () => {
    for (const file of HOME_FILES) {
      for (const needle of [
        "eyebrow=",
        "proofs={",
        "MascotQuote",
        "NumberTicker",
        "ComparisonSection",
        "FaqSection",
        "JourneyTour",
        "closing={{",
      ]) {
        expect(read(file), `${file}: ${needle}`).not.toContain(needle);
      }
    }
  });

  it("says who it is not for, and names no law and no filing", () => {
    expect(JSON.stringify(homeWords("fr").limits.facts)).toMatch(
      /restaurants, les cafés, les bars et les boulangeries/,
    );
    expect(JSON.stringify(homeWords("en").limits.facts)).toMatch(/restaurants, cafés, bars and bakeries/);
    for (const locale of ["fr", "en"] as const) {
      expect(JSON.stringify(homeWords(locale))).not.toMatch(
        /Loi 25|Loi 96|Law 25|Law 96|\b(we|on) (file|transmet)|transmission électronique|à Revenu/i,
      );
    }
  });
});

describe("the words are plain: no AI, no hype, no engine on the public pages", () => {
  const HYPE =
    /\bIA\b|\bAI\b|intelligen|artificial|assistant|sovkora|révolution|revolution|magic|magique|cutting-edge|game-chang/i;
  it("the landing, the meta and llms.txt never say it", () => {
    for (const m of [en, fr]) expect(words([m.landing, m.meta]).filter((w) => HYPE.test(w))).toEqual([]);
    // The home says « IA » in two places only, to say that a picture of our films was generated (home-page.test.ts holds which).
    for (const home of [homeWords("en"), homeWords("fr")]) {
      const credits = [home.hero.credit, home.study.credit];
      const plain = (w: string) => (credits.includes(w) ? w.replace(/générées? par IA|AI-generated/, "") : w);
      expect(words(home).filter((w) => HYPE.test(plain(w)))).toEqual([]);
    }
    expect(llmsText()).not.toMatch(HYPE);
  });
  it("the hero is short, in plain French first", () => {
    for (const m of [en, fr]) {
      expect(m.landing.title.length).toBeLessThanOrEqual(60);
      expect(words(m.landing)).not.toContain("—");
    }
    for (const locale of ["fr", "en"] as const) {
      const { title, lead } = homeWords(locale).hero;
      expect(title.filter((sentence) => sentence.length > 32)).toEqual([]);
      expect(lead.split(" ").length).toBeLessThanOrEqual(30);
    }
    expect(fr.landing.title).toBe("Vos clients réservent seuls.");
  });
  it("claims « designed for », never « compliant »", () => {
    const everything =
      JSON.stringify([en.meta, en.landing, fr.meta, fr.landing, homeWords("fr"), homeWords("en")]) + llmsText();
    expect(everything).not.toMatch(/conforme|conformité|compliant|compliance|complies with|certified for/i);
  });
  it("excludes restaurants, cafés, bars and bakeries, and llms.txt says so", () => {
    expect(llmsText()).toMatch(/restaurants, cafés, bars/i);
  });
});

describe("the first screen loads its proof first", () => {
  it("the CSP lets the CDN serve media (a video is not an image)", () => {
    expect(contentSecurityPolicy({ production: true, upgradeInsecure: true })).toContain(
      "media-src 'self' https://krizaka-assets.b-cdn.net",
    );
  });
});

describe("the bar", () => {
  it("carries no version chip (the version is in the footer) and groups the product's pages in one menu", () => {
    const bar = read("components/SiteChrome.tsx");
    expect(bar).not.toContain("NavBar.Badge");
    expect(bar).not.toContain("APP_VERSION");
    expect(read("lib/bar-items.ts")).toContain("publicBarLinks(");
  });
});

describe("the bar's language switch", () => {
  it("is the family's (a globe and the current code), in the bar and in the phone panel's preferences — never a pill naming the other language", () => {
    const bar = read("components/SiteChrome.tsx");
    expect(bar).toContain("NavBar.Language");
    expect(bar).toContain("NavBar.MobilePreferences");
    expect(bar).toContain("languagesFor(");
    expect(bar).not.toContain("hrefLang");
    expect(bar).not.toContain("otherLocale");
  });
});

describe("the responsive guard", () => {
  it("is a script that checks 360, 390, 430, 768, 1024 and 1440 px in both themes, and CI runs it", () => {
    const script = readFileSync(join(ROOT, "../../scripts/check-overflow.mjs"), "utf8");
    expect(script).toContain("export const WIDTHS = [360, 390, 430, 768, 1024, 1440]");
    expect(script).toContain('["dark", "light"]');
    expect(JSON.parse(readFileSync(join(ROOT, "../../package.json"), "utf8")).scripts["check:overflow"]).toBe(
      "node scripts/check-overflow.mjs",
    );
    // The pipeline is the org's node-ci.yml; its `after-build` step runs this repository's script after the production build.
    expect(readFileSync(join(ROOT, "../../.github/workflows/ci.yml"), "utf8")).toContain("'scripts/ci-after-build.sh'");
    expect(readFileSync(join(ROOT, "../../scripts/ci-after-build.sh"), "utf8")).toContain("check:overflow");
  });
});
