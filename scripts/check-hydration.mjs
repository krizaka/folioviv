#!/usr/bin/env node
// One rendering for the server and the browser (docs/ux/2026-10-full-review.md, A6 / K0): every page a visitor, a client
// and an owner open is hydrated in a browser whose time zone and language are a visitor's (Montréal, fr-CA) while the
// server runs in UTC as in production — the only way a text that differs between the two shows. Exits 1 listing every page
// × theme × width where React reported a hydration error, the console an error, or the page an uncaught exception.
//
//   HYDRATION_OWNER_EMAIL=… HYDRATION_OWNER_PASSWORD=… [HYDRATION_CLIENT_EMAIL=… HYDRATION_CLIENT_PASSWORD=…] \
//     node scripts/check-hydration.mjs --base http://localhost:3000 [--locale en-US] [--timezone America/Vancouver]
//
// HYDRATION_ADMIN_EMAIL / _PASSWORD add the administration console. Without credentials only the public pages are crawled. Passwords stay in the environment; nothing but the checks is printed.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { chromium } from "playwright-core";

/** A visitor's browser: Montréal's clock and the product's first language — never the server's UTC. */
export const BROWSER = { timezoneId: "America/Toronto", locale: "fr-CA" };
export const THEMES = ["dark", "light"];
/** After `load`, the time React takes to hydrate the streamed parts of a page (a hydration error is reported at once). A video that keeps streaming would never reach `networkidle`. */
const SETTLE_MS = 800;
/** A desktop and a phone: the frame draws different parts (the drawer, the sticky action) at each. */
export const VIEWPORTS = [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
  { width: 360, height: 780 },
];

/** Signed out: the home, the legal page, the auth pages, the three demo storefronts and the walker's, a service, the two 404s. */
export const PUBLIC_PAGES = [
  "/fr",
  "/en",
  "/fr/privacy",
  "/en/privacy",
  "/fr/sign-in",
  "/fr/sign-up",
  "/fr/forgot-password",
  "/fr/s/cedre-ciseaux",
  "/fr/s/encre-vive",
  "/fr/s/ferland-conseil",
  "/fr/s/pattes-saint-henri",
  "/en/s/pattes-saint-henri",
  "/fr/s/nope",
  "/fr/s/cedre-ciseaux/service/nope",
  "/fr/nope",
];

/** The owner's space, relative to `/app/<shop>` (`/app` itself leads to the shop's day and says which shop). */
export const OWNER_PAGES = [
  "/today",
  "/clients",
  "/invoices",
  "/invoices/new",
  "/books",
  "/team",
  "/shop",
  "/shop/languages",
];
/** The shop composer's address under `/app/<shop>`: its history lists the saved versions, whose dates once differed between the server and the browser (krizaka-internal#8545). */
export const COMPOSER_PAGE = "/settings/page?tab=composer";

/** The walker's draft route of a shop (the same route the composer saves through). */
export const draftRoute = (base, shopId) => `${base}/api/walker/page/draft?shopId=${shopId}`;

/** Saves the shop's draft as it is, so the composer has a version to list; the draft is read then written back unchanged. */
export async function saveVersion(context, base, shopId) {
  const url = draftRoute(base, shopId);
  const read = await context.request.get(url);
  if (!read.ok()) throw new Error(`reading the draft answered ${read.status()}`);
  const { page } = await read.json();
  const saved = await context.request.put(url, { data: page });
  if (!saved.ok()) throw new Error(`saving the draft answered ${saved.status()}`);
}

/** The administration console's tables (admin.folioviv.com serves them at the root; locally they sit under `/console`), in both languages: their dates once differed between the server and the browser (#4138). */
export const ADMIN_PAGES = ["fr", "en"].flatMap((l) =>
  ["shops", "invoices", "ledger", "audit"].map((p) => `/${l}/console/${p}`),
);
/** The account's own pages. */
export const ACCOUNT_PAGES = ["/app/profile", "/app/profile/security"];

/** The first record a list links (`<list>/<id>`), never its creation page (`<list>/new`) nor another list: the detail page to crawl. */
export const firstRecord = (hrefs, listPath) =>
  hrefs.find(
    (href) =>
      typeof href === "string" &&
      href.startsWith(`${listPath}/`) &&
      !/\/new(\?.*)?$/.test(href) &&
      !href.slice(listPath.length + 1).includes("/"),
  ) ?? null;

/** The pages a list's first record opens: the record, and for an invoice its correction screen (« Modifier », #207). */
export const detailPagesFor = (list, href) => (list.endsWith("/invoices") ? [href, `${href}/correct`] : [href]);

/**
 * One primary per screen (D1b, errata 2 of docs/ux/2026-10-full-review.md): never two `[data-primary]` on a page, and exactly one on
 * the owner's day, lists and invoice screens — the header's « Nouvelle facture » or the page's own (the next appointment, « Envoyer
 * la facture », the form's submit). A Boutique section holds its save; a page with nothing to do may have none.
 */
const ONE_PRIMARY = /\/app\/[^/]+\/(today|clients|invoices|books)(\/[^/?]+(\/correct)?)?(\?.*)?$/;
export const primaryProblem = (path, count) => {
  if (count > 1) return `${count} primary actions (one at most)`;
  if (count !== 1 && ONE_PRIMARY.test(path)) return `${count} primary actions (one expected)`;
  return null;
};

/**
 * No shift between the loading state and the loaded page (D6): the day, Clients and Factures draw their loading state in the
 * page's own boxes, so their layout shift (CLS, without input) stays under 0.01.
 */
const STEADY = /\/app\/[^/]+\/(today|clients|invoices)(\?.*)?$/;
export const shiftProblem = (path, cls) =>
  STEADY.test(path) && cls >= 0.01 ? `layout shift ${cls.toFixed(3)} (under 0.01 expected)` : null;

/** What every page owes besides one rendering: exactly one `h1` (the page's, never the frame's), one primary in view at most (a form may draw its submit once per width: the aside, the sticky action), no horizontal overflow. */
const audit = (page) =>
  page.evaluate(async () => ({
    cls: await new Promise((resolve) => {
      let total = 0;
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) if (!e.hadRecentInput) total += e.value;
      }).observe({ type: "layout-shift", buffered: true });
      setTimeout(() => resolve(total), 50);
    }),
    h1: document.querySelectorAll("h1").length,
    primary: [...document.querySelectorAll("[data-primary]")].filter((e) => e.checkVisibility()).length,
    overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
  }));
const judge = (report, { cls, h1, primary, overflow }, path) => {
  if (h1 !== 1) report("h1", `${h1} on the page (one expected)`);
  const shift = shiftProblem(path, cls);
  if (shift) report("cls", shift);
  const tooMany = primaryProblem(path, primary);
  if (tooMany) report("primary", tooMany);
  if (overflow) report("overflow", "the page scrolls sideways");
};

/** What React says when the server and the browser disagree (the minified codes in production, the sentences in development). */
export const isHydrationError = (text) =>
  /Minified React error #(418|419|420|421|422|423|424|425)\b|Hydration failed|hydrated but some attributes|did not match|Text content does not match|There was an error while hydrating/i.test(
    text,
  );

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : fallback;
};

/** A small local PMTiles file: the basemap's tiles, answered by the check itself so the run never reaches the media CDN (folioviv#3640). */
export const TILE_FIXTURE = fileURLToPath(new URL("./fixtures/basemap-empty.pmtiles", import.meta.url));
/** The basemap's tiles and glyphs, under `/maps/v1` (next.config proxies it to the CDN). */
const TILE_PATH = /\/maps\/v1\//;
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** The URL when it leaves the app's own host (http and https only: data: and blob: stay in the page), else null. Pure. */
export function externalRequest(url, base) {
  const { protocol, hostname, host } = new URL(url);
  if (protocol !== "http:" && protocol !== "https:") return null;
  return LOCAL_HOSTS.has(hostname) || host === new URL(base).host ? null : url;
}

/** What a page may load from another host as content (the org JSON's default avatars, fonts, media): served by a local stub. */
const STUBBED_TYPES = new Set(["image", "font", "media"]);
/** A 1×1 transparent PNG: the stub of an external image, so a CDN outage can never turn the check red. */
const EMPTY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);

/**
 * Every request of the context, so the check never reaches another host (folioviv#3640): the tiles come from the local fixture;
 * an external image, font or media file is answered by a local stub (the page legitimately shows the org's default avatars from
 * the CDN, krizaka-internal#3640); any other external request (fetch, script, document) fails the run with its URL and is aborted.
 */
export async function guardExternal(context, { base, problems }) {
  const tiles = readFileSync(TILE_FIXTURE);
  await context.route("**/*", async (route) => {
    const request = route.request();
    const url = request.url();
    const external = externalRequest(url, base);
    if (external && STUBBED_TYPES.has(request.resourceType())) {
      return request.resourceType() === "image"
        ? route.fulfill({ status: 200, contentType: "image/png", body: EMPTY_PNG })
        : route.fulfill({ status: 204, body: "" });
    }
    if (external) {
      problems.push(`external request to ${external} (the check talks to ${new URL(base).host} only)`);
      return route.abort();
    }
    if (TILE_PATH.test(new URL(url).pathname))
      return route.fulfill({ status: 200, contentType: "application/octet-stream", body: tiles });
    return route.continue();
  });
  return context;
}

/** Signs the context in through the product's own route; the cookie lands in the context's jar. */
async function signIn(context, base, email, password) {
  const answer = await context.request.post(`${base}/api/auth/sign-in`, { data: { email, password } });
  if (!answer.ok()) throw new Error(`sign-in as ${email} answered ${answer.status()}`);
}

/** The collector of one crawl: a problem is kept once per page, kind and opening words, and a page meant to be a 404 may log its failed load. */
function makeReporter(problems, state) {
  const seen = new Set();
  return (kind, text) => {
    // A page meant to be a 404 answers 404 (and its home link's prefetch is redirected): the browser logs that, not a defect.
    if (state.expected404 && text.startsWith("Failed to load resource")) return;
    const key = `${state.current} ${kind} ${text.slice(0, 80)}`;
    if (seen.has(key)) return;
    seen.add(key);
    problems.push(`${state.current}: ${kind}: ${text.replace(/\s+/g, " ").slice(0, 400)}`);
  };
}

/** Wires the page's console and uncaught errors to the reporter. */
function listenForErrors(page, report) {
  page.on(
    "console",
    (m) =>
      m.type() === "error" &&
      report(isHydrationError(m.text()) ? "hydration" : "console error", `${m.text()} ${m.location().url ?? ""}`),
  );
  page.on("pageerror", (e) =>
    report(isHydrationError(String(e.message)) ? "hydration" : "uncaught", String(e.message)),
  );
}

/** The first record of a list page, so the detail pages are crawled too (a client's file, an invoice); null when the page is no list or has none. */
async function recordOfList(page, path) {
  if (!/\/(clients|invoices)$/.test(path)) return null;
  const hrefs = await page.locator("main a[href]").evaluateAll((anchors) => anchors.map((a) => a.getAttribute("href")));
  return firstRecord(hrefs, path);
}

/** Opens one path and judges it; the status and final address are returned. */
async function openAndJudge(page, base, path, report) {
  const response = await page.goto(`${base}${path}`, { waitUntil: "load" });
  await page.waitForTimeout(SETTLE_MS);
  const final = new URL(page.url()).pathname;
  judge(report, await audit(page), final);
  return { final, status: response?.status() ?? 0 };
}

/** Stores the theme before any script of the page runs; a browser that refuses its storage keeps the default theme. */
function presetTheme(context, theme) {
  return context.addInitScript((t) => {
    try {
      localStorage.setItem("kz-theme", t);
    } catch (error) {
      globalThis.__themeStorageRefused = String(error);
    }
  }, theme);
}

/** Opens every path at the current width, and returns the first record each list page links. */
async function crawlPaths(page, { base, paths, account, report, state, visited, viewport, theme }) {
  const links = {};
  const who = account ? `${account.role} ` : "";
  for (const path of paths) {
    state.current = `${who}${path} @${viewport.width} ${theme}`;
    state.expected404 = path.endsWith("/nope");
    const { final, status } = await openAndJudge(page, base, path, report);
    visited.push({ path, final, status });
    // The two 404 checks must answer 404 and hydrate like any page; everything else must answer.
    if (state.expected404 ? status !== 404 : status >= 400) report("HTTP", String(status));
    const href = account ? await recordOfList(page, path) : null;
    if (href) links[path] = href;
  }
  return links;
}

/** Opens the detail pages found on this pass (a list's first record). */
async function crawlDetails(page, links, { base, account, report, state, visited, viewport, theme }) {
  for (const [list, record] of Object.entries(links)) {
    for (const href of detailPagesFor(list, record)) {
      state.current = `${account?.role ?? ""} ${href.replace(/^.*\/app\/[^/]+/, "")} (from ${list}) @${viewport.width} ${theme}`;
      state.expected404 = false;
      const { final } = await openAndJudge(page, base, href, report);
      visited.push({ path: href, final, status: 200, from: list });
    }
  }
}

/** Visits every path, in both themes and at both widths, and records what the browser reported. */
async function crawl(browser, { base, paths, theme, account, problems, visited, visitor }) {
  const context = await browser.newContext({ ...visitor, colorScheme: theme });
  await guardExternal(context, { base, problems });
  await presetTheme(context, theme);
  if (account) await signIn(context, base, account.email, account.password);
  const page = await context.newPage();
  const state = { current: "", expected404: false };
  const report = makeReporter(problems, state);
  listenForErrors(page, report);
  for (const viewport of VIEWPORTS) {
    await page.setViewportSize(viewport);
    const pass = { base, paths, account, report, state, visited, viewport, theme };
    await crawlDetails(page, await crawlPaths(page, pass), pass);
  }
  await context.close();
}

export async function check({ base, owner, client, admin, visitor = BROWSER }) {
  const browser = await chromium.launch();
  const problems = [];
  const visited = [];
  try {
    for (const theme of THEMES) {
      await crawl(browser, { base, paths: PUBLIC_PAGES, theme, problems, visited, visitor });
      if (owner) {
        const context = await browser.newContext(visitor);
        await guardExternal(context, { base, problems });
        await signIn(context, base, owner.email, owner.password);
        const page = await context.newPage();
        await page.goto(`${base}/fr/app`, { waitUntil: "load" });
        const root = new URL(page.url()).pathname.replace(/\/today.*$/, "");
        if (!/\/fr\/app\/[^/]+$/.test(root)) throw new Error(`the owner's /app did not lead to a shop's day (${root})`);
        await saveVersion(context, base, root.split("/").pop());
        await context.close();
        const paths = [
          ...[...OWNER_PAGES, COMPOSER_PAGE].map((p) => `${root}${p}`),
          root.replace("/fr/", "/en/") + "/today",
          ...ACCOUNT_PAGES.map((p) => `/fr${p}`),
        ];
        await crawl(browser, { base, paths, theme, account: { ...owner, role: "owner" }, problems, visited, visitor });
      }
      if (admin)
        await crawl(browser, {
          base,
          paths: ADMIN_PAGES,
          theme,
          account: { ...admin, role: "admin" },
          problems,
          visited,
          visitor,
        });
      if (client)
        await crawl(browser, {
          base,
          paths: ["/fr/app", "/fr/app/profile", "/fr/s/pattes-saint-henri"],
          theme,
          account: { ...client, role: "client" },
          problems,
          visited,
          visitor,
        });
    }
  } finally {
    await browser.close();
  }
  return { problems, visited };
}

const account = (prefix) =>
  process.env[`${prefix}_EMAIL`] && process.env[`${prefix}_PASSWORD`]
    ? { email: process.env[`${prefix}_EMAIL`], password: process.env[`${prefix}_PASSWORD`] }
    : undefined;

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/^.*\//, "/"))) {
  const base = arg("base", "http://localhost:3000").replace(/\/$/, "");
  const owner = account("HYDRATION_OWNER");
  const client = account("HYDRATION_CLIENT");
  const admin = account("HYDRATION_ADMIN");
  if (!owner)
    process.stdout.write("check-hydration: no HYDRATION_OWNER_* credentials — the signed-in pages are not crawled\n");
  const visitor = { timezoneId: arg("timezone", BROWSER.timezoneId), locale: arg("locale", BROWSER.locale) };
  const { problems, visited } = await check({ base, owner, client, admin, visitor });
  process.stdout.write(
    `check-hydration: ${visited.length} page loads in ${visitor.timezoneId} (${visitor.locale}), ${THEMES.length} themes, ${VIEWPORTS.length} widths\n`,
  );
  const details = [...new Set(visited.filter((v) => v.from).map((v) => v.path.replace(/^.*\/app\/[^/]+/, "")))];
  if (details.length) process.stdout.write(`check-hydration: detail pages found ${details.join(", ")}\n`);
  if (problems.length) {
    const lines = problems.map((p) => `  ${p}`).join("\n");
    process.stdout.write(`${problems.length} problem(s):\n${lines}\n`);
    process.exit(1);
  }
  process.stdout.write("ok: the server and the browser rendered the same pages\n");
}
