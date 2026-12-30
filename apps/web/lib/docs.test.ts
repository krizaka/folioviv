import { existsSync, globSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { helpHref } from "@krizaka/docs/link";
import { describe, expect, it } from "vitest";

import en from "../messages/en.json";
import fr from "../messages/fr.json";
import { DOC_IDS, docHref, HELP_ROUTES, isDocId, neighbours } from "./docs";
import { llmsText } from "./seo";
import { pagePath, PAGES } from "./site";

const ROOT = join(__dirname, "..");
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");

describe("the owner's guide (folioviv#382)", () => {
  it("is five pages at most, one job each, in both languages with the same sections", () => {
    expect(DOC_IDS).toEqual(["shop", "bookings", "invoices", "books", "data"]);
    expect(DOC_IDS.length).toBeLessThanOrEqual(5);
    for (const id of DOC_IDS) {
      const [e, f] = [en.docs.pages[id], fr.docs.pages[id]];
      expect(
        f.sections.map((s) => s.id),
        id,
      ).toEqual(e.sections.map((s) => s.id));
      for (const page of [e, f]) {
        expect(page.title.length).toBeGreaterThan(3);
        for (const s of page.sections)
          expect(s.p.join("").length + s.items.length, `${id}/${s.id}`).toBeGreaterThan(20);
      }
    }
  });

  it("every page builds in both languages: it has a route, a sitemap entry and a line in llms.txt", () => {
    expect(existsSync(join(ROOT, "app/[locale]/docs/page.tsx"))).toBe(true);
    const route = read("app/[locale]/docs/[page]/page.tsx");
    expect(route).toContain("generateStaticParams");
    expect(route).toContain("dynamicParams = false");
    for (const id of DOC_IDS) {
      expect(PAGES).toContain(`docs/${id}`);
      expect(docHref("fr", id)).toBe(`/fr/docs/${id}`);
      expect(isDocId(id)).toBe(true);
      expect(llmsText()).toContain(`/en/docs/${id}`);
    }
    expect(PAGES).toContain("docs");
    expect(isDocId("nope")).toBe(false);
    expect(pagePath("en", "docs")).toBe("/en/docs");
  });

  it("is in the bar (a flat link) and the footer", () => {
    expect(read("lib/bar-items.ts")).toContain('docs: pagePath(locale, "docs")');
    expect(read("components/SiteFooter.tsx")).toContain('pagePath(locale, "docs")');
  });

  it("every in-app « Help » link lands on its page", () => {
    const at = (address: string) => helpHref("/docs", HELP_ROUTES, address);
    for (const locale of ["en", "fr"] as const) {
      expect(at(`/${locale}/app/salon-1/today`)).toBe(docHref(locale, "bookings"));
      expect(at(`/${locale}/app/salon-1/invoices/F-12?paid=1`)).toBe(docHref(locale, "invoices"));
      expect(at(`/${locale}/app/salon-1/books`)).toBe(docHref(locale, "books"));
      expect(at(`/${locale}/app/salon-1/settings/languages`)).toBe(docHref(locale, "shop"));
      expect(at(`/${locale}/app/profile/data`)).toBe(docHref(locale, "data"));
      expect(at(`/${locale}/app/salon-1/clients`), "no page explains it: the contents").toBe(pagePath(locale, "docs"));
    }
    expect(new Set(Object.values(HELP_ROUTES)), "every page is reached from a screen").toEqual(new Set(DOC_IDS));
  });

  it("every screen with a help page exists", () => {
    const pages = globSync("app/[[]locale]/**/page.tsx", { cwd: ROOT });
    const screens = pages.map((file) =>
      file
        .replace("app/[locale]", "")
        .replace("/page.tsx", "")
        .replace(/\/\([^/]+\)/g, ""),
    );
    expect(screens).toContain("/app/[shop]/today");
    for (const screen of Object.keys(HELP_ROUTES)) expect(screens).toContain(screen);
  });

  it("reads in order, from the first page to the last", () => {
    expect(neighbours("shop")).toEqual({ previous: null, next: "bookings" });
    expect(neighbours("data")).toEqual({ previous: "books", next: null });
  });

  it("says only what is true: Folioviv prepares and never files, no escrow, no AI wording, no figure typed", () => {
    for (const d of [en.docs, fr.docs]) {
      const text = JSON.stringify(d);
      expect(text).not.toMatch(/escrow|séquestre|\bAI\b|\bIA\b|intellig|restaurant/i);
      expect(text).not.toMatch(/\d+ ?\$|\$ ?\d/);
    }
    expect(en.docs.pages.books.sections.find((s) => s.id === "file")!.p.join(" ")).toMatch(/never files a return/);
    expect(fr.docs.pages.books.sections.find((s) => s.id === "file")!.p.join(" ")).toMatch(
      /ne produit jamais de déclaration/,
    );
  });

  it("the guide's words about its own app match the app's words (the sections it names exist)", () => {
    const c = en.console;
    expect(en.docs.pages.invoices.sections.find((s) => s.id === "correct")!.p.join(" ")).toContain("credit note");
    expect(c.invoices.actions.correct).toBe("Correct");
    expect(c.books.lines["101"].label).toBeTruthy();
    expect(c.boutique.sections.languages).toBe("Languages");
    expect(c.boutique.sections.invoices).toBe("Invoice e-mails");
    expect(c.account.data.export).toBe("Export");
  });
});

describe("the guide's hub lists the five pages once (folioviv#440)", () => {
  it("keeps the list and drops the chips of the card above it", () => {
    const hub = read("app/[locale]/docs/page.tsx");
    expect(hub).toContain("links: []");
    expect(hub.match(/DOC_IDS\.map/g)).toHaveLength(1);
    expect(hub).toContain("popular={{");
  });
});
