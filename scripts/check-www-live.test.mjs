import { describe, expect, it } from "vitest";

import { checkLive, HOME_TITLES, reportOf } from "./check-www-live.mjs";

// What the approved apply asks the live www.folioviv.com (krizaka-internal#8504).
const SITE = "https://www.folioviv.com";
const home = (locale, title = HOME_TITLES[locale]) =>
  new Response(`<html lang="${locale}" data-surface="product"><title>Folioviv · ${title}</title></html>`);
const file = (type, text) => new Response(text, { headers: { "content-type": type } });
const notFound = () => new Response("not found", { status: 404 });

/** The site as `fetch` answers it, each address of `other` answering something else. */
const site = (other = {}) => {
  const answers = {
    [`${SITE}/`]: () => home("fr"),
    [`${SITE}/fr`]: () => home("fr"),
    [`${SITE}/en`]: () => home("en"),
    "https://folioviv.com/": () => new Response(null, { status: 308, headers: { location: `${SITE}/` } }),
    [`${SITE}/robots.txt`]: () => file("text/plain", `User-Agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`),
    [`${SITE}/sitemap.xml`]: () => file("text/xml", `<loc>${SITE}/fr/</loc><loc>${SITE}/en/</loc>`),
    [`${SITE}/og.png`]: () => file("image/png", "a picture"),
    [`${SITE}/llms.txt`]: () => file("text/plain; charset=utf-8", `- [Folioviv (en)](${SITE}/en/)`),
    ...other,
  };
  return async (url) => (answers[url] ?? notFound)();
};
const red = async (other) => (await checkLive(site(other))).filter(({ ok }) => !ok).map(({ line }) => line);

describe("the check of the live www.folioviv.com", () => {
  it("reads the title of each home in the words of the app", () => {
    expect(HOME_TITLES).toEqual({
      fr: "Vos rendez-vous et factures en ordre, vos taxes préparées.",
      en: "Your bookings and invoices in order, your taxes prepared.",
    });
  });

  it("passes on the export: the root and both homes answer 200, sign-in and sign-up 404 in both languages", async () => {
    const checks = await checkLive(site());
    expect(checks.map(({ line }) => line.split(",")[0])).toEqual([
      `${SITE}/ -> 200`,
      `${SITE}/fr -> 200`,
      `${SITE}/en -> 200`,
      `${SITE}/fr/sign-in -> 404`,
      `${SITE}/en/sign-in -> 404`,
      `${SITE}/fr/sign-up -> 404`,
      `${SITE}/en/sign-up -> 404`,
      `${SITE}/robots.txt -> 200`,
      `${SITE}/sitemap.xml -> 200`,
      `${SITE}/og.png -> 200`,
      `${SITE}/llms.txt -> 200`,
      `https://folioviv.com/ -> 308 ${SITE}/`,
    ]);
    expect(reportOf(checks)).toEqual({ text: expect.stringMatching(/\n12 of 12 checks pass$/), exitCode: 0 });
  });

  it("is red on another page at the root: an older one, or one that only sends elsewhere", async () => {
    expect(await red({ [`${SITE}/`]: () => home("fr", "En développement") })).toEqual([
      `${SITE}/ -> 200, NOT the home in fr`,
    ]);
    expect(await red({ [`${SITE}/`]: () => new Response("<html></html>") })).toEqual([
      `${SITE}/ -> 200, NOT the home in fr`,
    ]);
  });

  it("is red on a home in the other language, or missing", async () => {
    expect(await red({ [`${SITE}/en`]: () => home("fr") })).toEqual([`${SITE}/en -> 200, NOT the home in en`]);
    expect(await red({ [`${SITE}/fr`]: notFound })).toEqual([`${SITE}/fr -> 404, NOT the home in fr`]);
  });

  it.each(["fr/sign-in", "en/sign-in", "fr/sign-up", "en/sign-up"])("is red when /%s answers", async (door) => {
    const open = { [`${SITE}/${door}`]: () => new Response("<form></form>") };
    expect(await red(open)).toEqual([`${SITE}/${door} -> 200, expected 404`]);
  });

  it.each(["robots.txt", "sitemap.xml", "og.png", "llms.txt"])(
    "is red without /%s, or with another file",
    async (name) => {
      expect(await red({ [`${SITE}/${name}`]: notFound })).toEqual([
        `${SITE}/${name} -> 404, NOT the file of the export`,
      ]);
      const closed = () => file("text/html", "<html>User-Agent: *\nDisallow: /</html>");
      expect(await red({ [`${SITE}/${name}`]: closed })).toEqual([
        `${SITE}/${name} -> 200, NOT the file of the export`,
      ]);
    },
  );

  it("is red when the apex goes elsewhere, and says it with exit code 1", async () => {
    const elsewhere = () => new Response(null, { status: 308, headers: { location: "https://example.com/" } });
    const report = reportOf(await checkLive(site({ "https://folioviv.com/": elsewhere })));
    expect(report.exitCode).toBe(1);
    expect(report.text).toContain("RED https://folioviv.com/ -> 308 https://example.com/");
    expect(report.text).toMatch(/\n11 of 12 checks pass$/);
  });
});
