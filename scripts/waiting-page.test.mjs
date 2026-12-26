import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { buildSite, filesOf, sha256 } from "../deploy/waiting-page/build.mjs";
import { checkLive, reportOf } from "../deploy/waiting-page/check-live.mjs";

// The waiting page of www.folioviv.com (krizaka-internal#7396, #7954): the files a visitor receives today, kept byte for byte.
const PAGE = fileURLToPath(new URL("../deploy/waiting-page/", import.meta.url));
const SITE = "https://www.folioviv.com";

let folder;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "waiting-page-"));
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));

/** A copy of the page's folder a test may damage. */
const copyOfThePage = () => {
  const copy = join(folder, "copy");
  cpSync(join(PAGE, "site"), join(copy, "site"), { recursive: true });
  cpSync(join(PAGE, "site.sha256"), join(copy, "site.sha256"));
  return copy;
};

describe("the build of the waiting page", () => {
  it("writes every file of the live page, byte for byte", () => {
    const out = join(folder, "out");
    const written = buildSite(PAGE, out);
    expect(written).toBe(filesOf(join(PAGE, "site")).length);
    expect(filesOf(out)).toEqual(filesOf(join(PAGE, "site")));
    for (const file of filesOf(out)) {
      expect(readFileSync(join(out, file)).equals(readFileSync(join(PAGE, "site", file))), file).toBe(true);
    }
  });

  it("removes what an older build left", () => {
    const out = join(folder, "out");
    buildSite(PAGE, out);
    writeFileSync(join(out, "old.html"), "old");
    buildSite(PAGE, out);
    expect(existsSync(join(out, "old.html"))).toBe(false);
  });

  it("fails on a file that changed, and writes nothing", () => {
    const copy = copyOfThePage();
    writeFileSync(join(copy, "site", "fr", "index.html"), "<html></html>");
    expect(() => buildSite(copy, join(folder, "out"))).toThrow("changed: fr/index.html");
    expect(existsSync(join(folder, "out"))).toBe(false);
  });

  it("fails on a missing file and on a file nobody listed", () => {
    const copy = copyOfThePage();
    rmSync(join(copy, "site", "robots.txt"));
    writeFileSync(join(copy, "site", "price.html"), "<html></html>");
    expect(() => buildSite(copy, join(folder, "out"))).toThrow(/missing: robots\.txt[\s\S]*not listed: price\.html/);
  });
});

describe("the page a visitor sees", () => {
  const read = (file) => readFileSync(join(PAGE, "site", file), "utf8");
  const files = filesOf(join(PAGE, "site"));

  it.each(["fr", "en"])("/%s/ is a whole page: its language, its address, open to search engines", (locale) => {
    const html = read(`${locale}/index.html`);
    expect(html).toContain(`<html lang="${locale}"`);
    expect(html).toContain(`<link rel="canonical" href="${SITE}/${locale}/"/>`);
    expect(html).toContain('<meta name="robots" content="index, follow"/>');
    expect(html).toContain(`https://www.krizaka.com/${locale}/contact?topic=folioviv`);
  });

  it("/ sends the visitor to one of the two languages, French without JavaScript", () => {
    const html = read("index.html");
    expect(html).toContain('<noscript><meta http-equiv="refresh" content="0; url=/fr/"></noscript>');
    expect(html).toContain('<a href="/en/" lang="en">');
  });

  it("has its 404 page, its social card and the files search engines read", () => {
    for (const file of ["404.html", "og.png", "robots.txt", "sitemap.xml", "llms.txt"]) expect(files).toContain(file);
    expect(read("sitemap.xml")).toContain(`<loc>${SITE}/fr/</loc>`);
  });

  it("asks for no file it does not hold", () => {
    const pages = files.filter((file) => file.endsWith(".html"));
    const asked = pages.flatMap((page) =>
      [...read(page).matchAll(/(?:src|href)="\/(_next\/[^"]+)"/g)].map((match) => match[1]),
    );
    expect(asked.length).toBeGreaterThan(0);
    expect(asked.filter((file) => !files.includes(file))).toEqual([]);
  });

  it("holds no screen of the app: no sign-in, no sign-up, no price", () => {
    expect(files.filter((file) => /sign-in|sign-up|login|register|pricing/.test(file))).toEqual([]);
  });
});

describe("the check of the live site", () => {
  const listed = new Map([["fr/index.html", sha256("bonjour")]]);
  /** A site as `fetch` answers it: what `/fr/` holds, and where the apex goes. */
  const site =
    ({ page = "bonjour", apex = `${SITE}/` } = {}) =>
    async (url) => {
      if (url === `${SITE}/fr/`) return new Response(page);
      if (url === "https://folioviv.com/") return new Response(null, { status: 308, headers: { location: apex } });
      return new Response("not found", { status: 404 });
    };
  const verdicts = async (get) => (await checkLive(listed, SITE, get)).map(({ ok }) => ok);

  it("passes when the page, the 404 answer and the apex are right", async () => {
    expect(await verdicts(site())).toEqual([true, true, true]);
  });

  it("is red when a file is another one, or the apex goes elsewhere", async () => {
    expect(await verdicts(site({ page: "autre" }))).toEqual([false, true, true]);
    expect(await verdicts(site({ apex: "https://example.com/" }))).toEqual([true, true, false]);
  });

  it("reports each red line, counts last, and exits 1 on one red", async () => {
    const green = reportOf(await checkLive(listed, SITE, site()));
    expect(green.exitCode).toBe(0);
    expect(green.text).toMatch(/^ok {2}[^\n]*same bytes\n[\s\S]*\n3 of 3 checks pass$/);
    const red = reportOf(await checkLive(listed, SITE, site({ page: "autre" })));
    expect(red.exitCode).toBe(1);
    expect(red.text).toContain(`RED ${SITE}/fr/ -> 200, NOT the file of the repository`);
    expect(red.text).toMatch(/2 of 3 checks pass$/);
  });
});
