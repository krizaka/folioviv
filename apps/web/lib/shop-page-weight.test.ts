import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { compact } from "./test-source";

/**
 * What keeps a shop's public page light and still (ADR-004, folioviv#459, #460): the budgets themselves are measured in CI (`scripts/check-perf-budgets.mjs`);
 * these hold the causes that were found, so a change that brings one back fails here, before the measure.
 */
const read = (path: string) => readFileSync(join(__dirname, "..", path), "utf8");
const SHOP = "app/[locale]/s/[slug]/(public)";

describe("a shop's public page paints its first screen at once", () => {
  it("streams no skeleton in front of the page: the hero is in the first chunk with its image preload, and nothing swaps in after it (CLS)", () => {
    expect(existsSync(join(__dirname, "..", SHOP, "loading.tsx"))).toBe(false);
    // The booking steps keep theirs, one level down: a `loading.tsx` on `service/` itself would wrap `[id]/layout.tsx` and send the 404 after a 200 (folioviv#293).
    expect(existsSync(join(__dirname, "..", SHOP, "service/loading.tsx"))).toBe(false);
    expect(existsSync(join(__dirname, "..", SHOP, "service/[id]/loading.tsx"))).toBe(true);
  });

  it("preloads the cover with a high priority, from the server render", () => {
    const view = read("components/shop/ShopPageView.tsx");
    expect(compact(view)).toContain(
      compact(
        'preload(plan.cover.src, { as: "image", fetchPriority: "high", imageSrcSet: phone, imageSizes: "100vw", media: PHONE_MEDIA })',
      ),
    );
    expect(view.startsWith('"use client"')).toBe(false);
  });
});

describe("what the visitor only reads is drawn on the server (krizaka-internal#8312)", () => {
  it("the reviews section sends no script: its words need a function, which a server component builds as well", () => {
    expect(read("components/shop/ShopReviews.tsx")).not.toContain('"use client"');
  });
});

describe("the bar ships no catalogue and no session code to a visitor with no session", () => {
  it("the client bar receives its words: no dictionary reaches the browser", () => {
    const bar = read("components/SiteChrome.tsx");
    expect(bar).not.toMatch(/import \{[^}]*\b(translator|getDictionary|i18n)\b[^}]*\} from "@\/lib\/i18n"/);
    expect(bar).not.toContain("BarSession");
  });

  it("a shop's page wears the platform's bar, which holds no session and no menu; a page that says `anonymous` has the signed-out one", () => {
    const page = read(`${SHOP}/page.tsx`);
    expect(page).toContain("<ShopBar");
    expect(page).not.toContain("SiteHeader");
    expect(read("components/shop/ShopBar.tsx")).not.toMatch(/"use client"|BarSession|SignedOutActions/);
    const header = read("components/SiteHeader.tsx");
    expect(compact(header)).toContain(compact("anonymous ? <SignedOutActions"));
  });

  it("the account island (query client, `/api/me` schema, account menu) is a chunk of its own, asked for once the page has loaded", () => {
    const lazy = read("components/account/LazyBarSession.tsx");
    expect(lazy).toContain('import("@/components/account/BarSession")');
    expect(lazy).toContain('"load"');
    expect(lazy).not.toMatch(/^import \{ BarSession/m);
  });

  it("the bar's theme and language, drawn in the bar and in the phone's panel, are written once", () => {
    const bar = read("components/SiteChrome.tsx");
    expect(bar.match(/<ThemeToggle\b/g)).toHaveLength(1);
    expect(bar.match(/<NavBar\.Language\b/g)).toHaveLength(1);
  });

  it("the core says that it does nothing on import, so a page loads only the parts of it that it uses", () => {
    expect(JSON.parse(read("../../packages/core/package.json")).sideEffects).toBe(false);
  });

  it("the realtime island is mounted only when the setting is on", () => {
    expect(read(`${SHOP}/page.tsx`)).toMatch(/\{live \? <StorefrontLive/);
  });
});
