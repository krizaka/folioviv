#!/usr/bin/env node
// Is www.folioviv.com the public export (krizaka-internal#8504)? `/` and both homes answer with the home's own title, sign-in and
// sign-up are 404 in both languages, robots.txt, the sitemap, the social card and llms.txt are the export's, and the apex goes to www. Read-only, no dependency: the approved apply runs it with no install.
//   node scripts/check-www-live.mjs
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { PUBLIC_LOCALES, PUBLIC_ROOT_LOCALE } from "../apps/web/lib/public-build/routes.mjs";

/** The one address of the site: never an argument, so the command reads no other one. */
const ORIGIN = "https://www.folioviv.com";
const APEX = "https://folioviv.com/";

/** The title the app gives its home in each language, after the product's name. */
export const HOME_TITLES = Object.fromEntries(
  PUBLIC_LOCALES.map((locale) => {
    const words = readFileSync(new URL(`../apps/web/messages/${locale}.json`, import.meta.url), "utf8");
    return [locale, JSON.parse(words).landing.title];
  }),
);

async function checkHome(url, locale, get) {
  const answer = await get(url);
  const page = await answer.text();
  const ok =
    answer.status === 200 &&
    page.includes(`<html lang="${locale}"`) &&
    page.includes(` · ${HOME_TITLES[locale]}</title>`);
  return { ok, line: `${url} -> ${answer.status}, ${ok ? "" : "NOT "}the home in ${locale}` };
}

async function checkClosed(url, get) {
  const { status } = await get(url);
  const ok = status === 404;
  return { ok, line: `${url} -> ${status}${ok ? "" : ", expected 404"}` };
}

/** What each file beside the pages must be: its type, and a text only the open public site says. */
const SITE_FILES = {
  "robots.txt": { type: "text/plain", says: `Sitemap: ${ORIGIN}/sitemap.xml` },
  "sitemap.xml": { type: "text/xml", says: `<loc>${ORIGIN}/en/</loc>` },
  "og.png": { type: "image/png", says: "" },
  "llms.txt": { type: "text/plain", says: `${ORIGIN}/en/` },
};

async function checkFile([name, { type, says }], get) {
  const url = `${ORIGIN}/${name}`;
  const answer = await get(url);
  const text = await answer.text();
  const ok = answer.status === 200 && !!answer.headers.get("content-type")?.startsWith(type) && text.includes(says);
  return { ok, line: `${url} -> ${answer.status}${ok ? "" : ", NOT the file of the export"}` };
}

async function checkApex(get) {
  const answer = await get(APEX);
  const target = answer.headers.get("location");
  return { ok: answer.status === 308 && target === `${ORIGIN}/`, line: `${APEX} -> ${answer.status} ${target}` };
}

/** One line per check, each with its verdict. `get` is `fetch`, given by the caller. */
export function checkLive(get) {
  return Promise.all([
    checkHome(`${ORIGIN}/`, PUBLIC_ROOT_LOCALE, get),
    ...PUBLIC_LOCALES.map((locale) => checkHome(`${ORIGIN}/${locale}`, locale, get)),
    ...["sign-in", "sign-up"].flatMap((door) =>
      PUBLIC_LOCALES.map((locale) => checkClosed(`${ORIGIN}/${locale}/${door}`, get)),
    ),
    ...Object.entries(SITE_FILES).map((file) => checkFile(file, get)),
    checkApex(get),
  ]);
}

/** What the command prints, the count last, and its exit code: 1 when a check is red. */
export function reportOf(checks) {
  const passed = checks.filter(({ ok }) => ok).length;
  const lines = checks.map(({ ok, line }) => `${ok ? "ok " : "RED"} ${line}`);
  return {
    text: [...lines, `${passed} of ${checks.length} checks pass`].join("\n"),
    exitCode: passed === checks.length ? 0 : 1,
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { text, exitCode } = reportOf(await checkLive((url) => fetch(url, { redirect: "manual" })));
  console.log(text);
  process.exitCode = exitCode;
}
