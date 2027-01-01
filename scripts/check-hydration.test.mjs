import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { compact } from "../apps/web/lib/test-source";

import {
  ACCOUNT_PAGES,
  ADMIN_PAGES,
  BROWSER,
  COMPOSER_PAGE,
  draftRoute,
  saveVersion,
  detailPagesFor,
  externalRequest,
  guardExternal,
  TILE_FIXTURE,
  firstRecord,
  isHydrationError,
  OWNER_PAGES,
  primaryProblem,
  PUBLIC_PAGES,
  shiftProblem,
  THEMES,
  VIEWPORTS,
} from "./check-hydration.mjs";

describe("the hydration crawl (one rendering for the server and the browser, K0)", () => {
  it("hydrates in a visitor's browser — Montréal's clock and the product's first language — never the server's UTC", () => {
    expect(BROWSER.timezoneId).toBe("America/Toronto");
    expect(BROWSER.locale).toBe("fr-CA");
  });

  it("covers every screen the review found broken: the legal page, the storefronts, the owner's day, clients, invoices, books, team, the account", () => {
    for (const page of [
      "/fr/privacy",
      "/fr/s/cedre-ciseaux",
      "/fr/s/encre-vive",
      "/fr/s/pattes-saint-henri",
      "/en/s/pattes-saint-henri",
      "/fr",
      "/fr/sign-in",
      "/fr/nope",
    ])
      expect(PUBLIC_PAGES).toContain(page);
    for (const page of ["/today", "/clients", "/invoices", "/invoices/new", "/books", "/team", "/shop"])
      expect(OWNER_PAGES).toContain(page);
    for (const page of ["/app/profile", "/app/profile/security"]) expect(ACCOUNT_PAGES).toContain(page);
    expect(THEMES).toEqual(["dark", "light"]);
    expect(VIEWPORTS.map((v) => v.width)).toEqual([1440, 390, 360]);
  });

  it("crawls the administration console's tables too, in both languages (#4138: the dates differed between server and browser)", () => {
    for (const page of ["/fr/console/shops", "/en/console/invoices", "/fr/console/ledger", "/en/console/audit"])
      expect(ADMIN_PAGES).toContain(page);
  });

  it("owes every page one h1 (the page's, never the frame's) and no sideways scroll, down to 360 px", () => {
    const source = readFileSync(new URL("./check-hydration.mjs", import.meta.url), "utf8");
    for (const needle of [
      'document.querySelectorAll("h1").length',
      "scrollWidth > document.documentElement.clientWidth",
      'report("h1"',
      'report("overflow"',
    ])
      expect(compact(source)).toContain(compact(needle));
  });

  it("recognises React's hydration errors, minified or not", () => {
    expect(
      isHydrationError(
        "Minified React error #418; visit https://react.dev/errors/418?args[]=text&args[]= for the full message",
      ),
    ).toBe(true);
    expect(isHydrationError("Minified React error #425; visit …")).toBe(true);
    expect(isHydrationError("Hydration failed because the server rendered text didn't match the client.")).toBe(true);
    expect(
      isHydrationError(
        "A tree hydrated but some attributes of the server rendered HTML didn't match the client properties.",
      ),
    ).toBe(true);
    expect(isHydrationError("Failed to load resource: the server responded with a status of 404")).toBe(false);
  });

  it("refuses a console error and an uncaught exception on any page, and signs in through the product's own route", () => {
    const source = readFileSync(new URL("./check-hydration.mjs", import.meta.url), "utf8");
    for (const needle of [
      'page.on("console"',
      'page.on("pageerror"',
      "/api/auth/sign-in",
      'localStorage.setItem("kz-theme"',
    ])
      expect(compact(source)).toContain(compact(needle));
  });

  it("crawls the first record of a list, never its creation page nor a deeper address", () => {
    const shop = "/fr/app/0b1c";
    const invoices = [
      `${shop}/invoices/new`,
      `${shop}/invoices/i-1`,
      `${shop}/invoices/i-2`,
      `${shop}/invoices/i-1/correct`,
    ];
    expect(firstRecord(invoices, `${shop}/invoices`)).toBe(`${shop}/invoices/i-1`);
    expect(
      firstRecord(
        [`${shop}/invoices/new?client=c-1`, `${shop}/invoices/i-1/correct`, `${shop}/clients/c-1`],
        `${shop}/invoices`,
      ),
    ).toBeNull();
    expect(firstRecord([`${shop}/clients`, null, `${shop}/clients/c-9`], `${shop}/clients`)).toBe(
      `${shop}/clients/c-9`,
    );
  });

  it("lets another visitor be tried (--locale, --timezone) and expects the two 404 checks to answer 404", () => {
    const source = readFileSync(new URL("./check-hydration.mjs", import.meta.url), "utf8");
    for (const needle of [
      'arg("timezone", BROWSER.timezoneId)',
      'arg("locale", BROWSER.locale)',
      "expected404 ? status !== 404 : status >= 400",
    ])
      expect(source).toContain(needle);
    expect(PUBLIC_PAGES.filter((p) => p.endsWith("/nope"))).toEqual([
      "/fr/s/nope",
      "/fr/s/cedre-ciseaux/service/nope",
      "/fr/nope",
    ]);
  });

  it("crawls the correction screen of the first invoice too, and the page of a client's file as it is", () => {
    const shop = "/fr/app/0b1c";
    expect(detailPagesFor(`${shop}/invoices`, `${shop}/invoices/i-1`)).toEqual([
      `${shop}/invoices/i-1`,
      `${shop}/invoices/i-1/correct`,
    ]);
    expect(detailPagesFor(`${shop}/clients`, `${shop}/clients/c-9`)).toEqual([`${shop}/clients/c-9`]);
  });

  it("owes the client with no file and the correction screen a page heading of their own (the frame renders none)", () => {
    const acct = readFileSync(
      new URL("../apps/web/app/[locale]/(app)/app/(account)/page.tsx", import.meta.url),
      "utf8",
    );
    const home = readFileSync(new URL("../apps/web/components/app/ClientHome.tsx", import.meta.url), "utf8");
    const correct = readFileSync(
      new URL("../apps/web/app/[locale]/(app)/app/[shop]/invoices/[id]/correct/page.tsx", import.meta.url),
      "utf8",
    );
    // The client space (K7) renders its heading before the empty state, with or without a file (ClientHome.test.tsx counts the h1).
    expect(acct).toContain("<ClientHome");
    expect(compact(home)).toMatch(/<PageHeader.*files\.length===0\?<EmptyState/);
    expect(correct).toContain("<PageHeader");
  });
});

describe("the composer's history is crawled too (krizaka-internal#8545)", () => {
  it("visits the composer of a shop with a saved version", async () => {
    expect(COMPOSER_PAGE).toBe("/settings/page?tab=composer");
    const calls = [];
    const page = { preset: { id: "look" } };
    const context = {
      request: {
        get: async (url) => (calls.push(`get ${url}`), { ok: () => true, json: async () => ({ page }) }),
        put: async (url, { data }) => (calls.push(`put ${url} ${JSON.stringify(data)}`), { ok: () => true }),
      },
    };
    await saveVersion(context, "http://localhost:3000", "s-1");
    const url = draftRoute("http://localhost:3000", "s-1");
    expect(calls).toEqual([`get ${url}`, `put ${url} ${JSON.stringify(page)}`]);
    const source = readFileSync(new URL("./check-hydration.mjs", import.meta.url), "utf8");
    expect(compact(source)).toContain(compact("[...OWNER_PAGES, COMPOSER_PAGE].map((p) => `${root}${p}`)"));
    expect(compact(source)).toContain(compact('await saveVersion(context, base, root.split("/").pop())'));
  });
});

describe("one primary per screen, crawled on every owner page (D1b)", () => {
  it("wants exactly one on the day, the lists and an invoice's screens", () => {
    for (const path of [
      "/fr/app/s-1/today",
      "/fr/app/s-1/clients",
      "/fr/app/s-1/clients/c-1",
      "/fr/app/s-1/invoices",
      "/fr/app/s-1/invoices/new",
      "/fr/app/s-1/invoices/i-1",
      "/fr/app/s-1/invoices/i-1/correct",
      "/en/app/s-1/books",
    ]) {
      expect(primaryProblem(path, 1), path).toBeNull();
      expect(primaryProblem(path, 0), path).toMatch(/one expected/);
      expect(primaryProblem(path, 2), path).toMatch(/one at most/);
    }
  });

  it("allows none where there is nothing to do, never two", () => {
    for (const path of ["/fr/app/s-1/settings/team", "/fr/app/profile", "/fr/s/pattes-saint-henri"]) {
      expect(primaryProblem(path, 0), path).toBeNull();
      expect(primaryProblem(path, 2), path).toMatch(/one at most/);
    }
  });
});

describe("no shift between loading and loaded (D6)", () => {
  it("holds the day, Clients and Factures under a CLS of 0.01, and leaves the other pages to the browser", () => {
    for (const path of ["/fr/app/s-1/today", "/fr/app/s-1/clients", "/en/app/s-1/invoices"]) {
      expect(shiftProblem(path, 0), path).toBeNull();
      expect(shiftProblem(path, 0.02), path).toMatch(/layout shift 0\.020/);
    }
    expect(shiftProblem("/fr/s/pattes-saint-henri", 0.3)).toBeNull();
  });
});

describe("the check makes no external request (folioviv#3640)", () => {
  const base = "http://localhost:3000";

  it("names a request to any host but the app's own, and lets localhost, data: and blob: through", () => {
    expect(externalRequest("http://localhost:3000/fr", base)).toBeNull();
    expect(externalRequest("http://127.0.0.1:3000/fr", base)).toBeNull();
    expect(externalRequest("data:image/png;base64,AAAA", base)).toBeNull();
    expect(externalRequest("blob:http://localhost:3000/abc", base)).toBeNull();
    const cdn = "https://krizaka-assets.b-cdn.net/org/v1/maps/tiles/quebec-20261012.pmtiles";
    expect(externalRequest(cdn, base)).toBe(cdn);
  });

  it("fails the run with the offending URL, and aborts the request", async () => {
    let handler;
    const context = { route: async (_pattern, fn) => (handler = fn) };
    const problems = [];
    await guardExternal(context, { base, problems });
    const url = "https://krizaka-assets.b-cdn.net/org/v1/maps/tiles/quebec-20261012.pmtiles";
    const calls = [];
    const route = (u, type = "fetch") => ({
      request: () => ({ url: () => u, resourceType: () => type }),
      abort: async () => calls.push(`abort ${u}`),
      continue: async () => calls.push(`continue ${u}`),
      fulfill: async ({ status }) => calls.push(`fulfill ${status} ${u}`),
    });
    await handler(route(url));
    await handler(route(`${base}/fr`, "document"));
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain(url);
    expect(problems[0]).toMatch(/external request/);
    expect(calls).toEqual([`abort ${url}`, `continue ${base}/fr`]);
  });

  // A bug means a missing guard: the first version aborted the org's default avatars (CDN images the page is meant to show) and
  // turned the PR red (run 43623598441). An external image, font or media file is stubbed locally, never fetched, never a problem.
  it("answers an external image, font or media file with a local stub, and still fails an external fetch or script", async () => {
    let handler;
    const context = { route: async (_pattern, fn) => (handler = fn) };
    const problems = [];
    await guardExternal(context, { base, problems });
    const calls = [];
    const route = (u, type) => ({
      request: () => ({ url: () => u, resourceType: () => type }),
      abort: async () => calls.push(`abort ${u}`),
      continue: async () => calls.push(`continue ${u}`),
      fulfill: async ({ status }) => calls.push(`fulfill ${status} ${u}`),
    });
    const avatar = "https://krizaka-assets.b-cdn.net/defaults/v1/person/digital-creator-256.webp";
    const font = "https://fonts.example.org/a.woff2";
    const script = "https://cdn.example.org/tracker.js";
    await handler(route(avatar, "image"));
    await handler(route(font, "font"));
    await handler(route(script, "script"));
    expect(calls).toEqual([`fulfill 200 ${avatar}`, `fulfill 204 ${font}`, `abort ${script}`]);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain(script);
  });

  it("serves the map's tiles from a local fixture, so the basemap still draws", () => {
    expect(TILE_FIXTURE.endsWith("basemap-empty.pmtiles")).toBe(true);
    expect(readFileSync(TILE_FIXTURE).subarray(0, 7).toString()).toBe("PMTiles");
    const source = readFileSync(new URL("./check-hydration.mjs", import.meta.url), "utf8");
    expect(source).toContain("TILE_PATH.test(new URL(url).pathname)");
  });

  it("reads the tile upstream from a setting, read once, never a URL in the rewrite", () => {
    const config = readFileSync(new URL("../apps/web/next.config.mjs", import.meta.url), "utf8");
    expect(config).toContain("APP_MAPS_UPSTREAM");
  });
});
