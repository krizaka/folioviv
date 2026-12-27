import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  checkRoutes,
  exportDirOf,
  exportProblems,
  GUARD_BIN,
  guardArgs,
  routeOf,
} from "../../scripts/check-public-export.mjs";
import { PUBLIC_ROOT_LOCALE, PUBLIC_ROUTES } from "./routes.mjs";

/** The export check of the public build (krizaka-internal#4626): a clean export passes; each way out of the list fails. */
let dir: string;
const put = (file: string, text = "<html></html>") => {
  mkdirSync(dirname(join(dir, file)), { recursive: true });
  writeFileSync(join(dir, file), text);
};
const sitemapOf = (routes: string[]) =>
  `<urlset>${routes.map((route) => `<url><loc>https://www.folioviv.com${route}/</loc></url>`).join("")}</urlset>`;
const cleanExport = () => {
  for (const route of PUBLIC_ROUTES) {
    put(join(route, "index.html"));
  }
  put("404.html");
  put("_not-found/index.html");
  put("_next/static/chunks/app.js", "export const a = 1;");
  put("robots.txt", "User-Agent: *\nAllow: /\n\nSitemap: https://www.folioviv.com/sitemap.xml\n");
  put("sitemap.xml", sitemapOf(PUBLIC_ROUTES.filter((route) => route !== "/")));
  put("og.png", "a picture");
  put("llms.txt", "# Folioviv\n");
};

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "public-export-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe("the exported routes", () => {
  it("are the root, the home, the docs (hub and five pages) and the privacy page in both languages, nothing else", () => {
    expect(PUBLIC_ROUTES).toEqual([
      "/",
      "/fr",
      "/fr/docs",
      "/fr/docs/shop",
      "/fr/docs/bookings",
      "/fr/docs/invoices",
      "/fr/docs/books",
      "/fr/docs/data",
      "/fr/privacy",
      "/en",
      "/en/docs",
      "/en/docs/shop",
      "/en/docs/bookings",
      "/en/docs/invoices",
      "/en/docs/books",
      "/en/docs/data",
      "/en/privacy",
    ]);
  });

  it("are read from a folder or a flat file alike", () => {
    expect(routeOf("/o", "/o/fr/docs/index.html")).toBe("/fr/docs");
    expect(routeOf("/o", "/o/fr/docs.html")).toBe("/fr/docs");
    expect(routeOf("/o", "/o/fr/index.html")).toBe("/fr");
  });
});

describe("the export check", () => {
  it("passes on the public pages and the host's 404", () => {
    cleanExport();
    expect(checkRoutes(dir)).toEqual([]);
    expect(exportProblems(dir)).toEqual([]);
  });

  it("fails when `/` is not the home itself (krizaka-internal#6508)", () => {
    cleanExport();
    put("index.html", '<html><meta http-equiv="refresh" content="0; url=/fr/"></html>');
    expect(exportProblems(dir)).toEqual([`/ is not the home of /${PUBLIC_ROOT_LOCALE}`]);
    rmSync(join(dir, "index.html"));
    expect(exportProblems(dir)).toEqual(["missing public route: /"]);
  });

  it("fails without the 404 page, which the host answers for every other address", () => {
    cleanExport();
    rmSync(join(dir, "404.html"));
    expect(exportProblems(dir)).toEqual(["missing 404 page: 404.html"]);
  });

  it.each(["/en/sign-up", "https://www.folioviv.com/en/sign-up/", "/en/sign-up?next=%2Fen"])(
    "fails on a link to %s, in a page or in the data its router reads",
    (href) => {
      cleanExport();
      put("en/docs/index.html", `<html><a href="${href}">Open an account</a></html>`);
      put("en/index.txt", `["$","a",null,{"href":"${href}"}]`);
      expect(exportProblems(dir).sort()).toEqual([
        "sign-up link in en/docs/index.html",
        "sign-up link in en/index.txt",
      ]);
    },
  );

  it("lets a page say that sign-up is closed", () => {
    cleanExport();
    put("en/docs/index.html", "<html><p>Sign-up is closed.</p></html>");
    expect(exportProblems(dir)).toEqual([]);
  });

  it.each(["robots.txt", "sitemap.xml", "og.png", "llms.txt"])("fails without %s", (file) => {
    cleanExport();
    rmSync(join(dir, file));
    expect(exportProblems(dir)).toEqual([`missing or empty file: ${file}`]);
    put(file, "");
    expect(exportProblems(dir)).toEqual([`missing or empty file: ${file}`]);
  });

  it("fails on a sitemap that lists another page, or forgets one", () => {
    cleanExport();
    put(
      "sitemap.xml",
      sitemapOf([...PUBLIC_ROUTES.filter((route) => !["/", "/en/privacy"].includes(route)), "/en/pricing"]),
    );
    expect(exportProblems(dir)).toEqual(["sitemap.xml lists /en/pricing", "sitemap.xml forgets /en/privacy"]);
  });

  it("fails on a public page closed to search engines, never on the 404 page", () => {
    cleanExport();
    const closed = '<html><meta name="robots" content="noindex, nofollow"/></html>';
    put("404.html", closed);
    put("en/privacy/index.html", closed);
    expect(exportProblems(dir)).toEqual(["closed to search engines: /en/privacy"]);
  });

  it.each([
    "fr/sign-in",
    "en/download",
    "fr/terms",
    "en/pricing",
    "fr/explore",
    "en/app",
    "fr/s/pattes-saint-henri",
    "es",
  ])("fails on the route /%s", (route) => {
    cleanExport();
    put(`${route}/index.html`);
    expect(checkRoutes(dir)).toContain(`route outside the public list: /${route}`);
  });

  it("fails on a missing public route", () => {
    cleanExport();
    rmSync(join(dir, "en/privacy"), { recursive: true });
    expect(checkRoutes(dir)).toContain("missing public route: /en/privacy");
  });
});

describe("exportDirOf", () => {
  const app = "/repo/apps/web";
  it("defaults to out-public in the app", () => {
    expect(exportDirOf(undefined, app)).toBe("/repo/apps/web/out-public");
  });
  it("accepts a folder inside the app", () => {
    expect(exportDirOf("out-public", app)).toBe("/repo/apps/web/out-public");
  });
  it("refuses a folder outside the app", () => {
    expect(() => exportDirOf("../../etc", app)).toThrow(/outside/);
    expect(() => exportDirOf("/etc", app)).toThrow(/outside/);
  });
});

/** The shared guard (@krizaka/config export-guard, krizaka-internal#4626) judges what the pages carry: red on a sign-in link, green on a clean export. */
describe("the shared export guard", () => {
  const appDir = join(__dirname, "../..");
  const guard = async (folder: string) => {
    const org = await import("@krizaka/org");
    const args = guardArgs(relative(appDir, folder), org);
    return spawnSync(process.execPath, [GUARD_BIN, ...args], { cwd: appDir, encoding: "utf8" });
  };
  it("refuses a folder that could read as an option or leave the app", async () => {
    const org = await import("@krizaka/org");
    expect(() => guardArgs("--help", org)).toThrow(/plain relative path/);
    expect(() => guardArgs("a b; rm", org)).toThrow(/plain relative path/);
    expect(guardArgs("out-public", org)[0]).toBe("./out-public");
  });
  let inside: string;
  beforeEach(() => {
    inside = mkdtempSync(join(appDir, "guard-fixture-"));
    mkdirSync(join(inside, "fr"));
  });
  afterEach(() => rmSync(inside, { recursive: true, force: true }));

  it("is red on an export with a sign-in link", async () => {
    writeFileSync(join(inside, "fr/index.html"), '<html><a href="/fr/sign-in">Sign in</a></html>');
    const run = await guard(inside);
    expect(run.status).toBe(1);
    expect(run.stderr).toMatch(/sign-in/i);
  });

  it("is green on a clean export", async () => {
    writeFileSync(join(inside, "fr/index.html"), "<html><p>Hello</p></html>");
    expect((await guard(inside)).status).toBe(0);
  });
});
