#!/usr/bin/env node
// MANUAL TOOL (ADR-026), run by a person; owner: folioviv lane; listed in README.md « Manual tools ».
// Records what the home shows of the public shop pages: the client's phone (`phone-booking`), the shop on a computer (`web-shop`) and the
// three trades' stills, in two languages and two themes, into the folder `apps/web/scripts/publish-home-media.mjs` reads.
// The merchant's take (`mac-hours`) is not made here. Fictional demo shops only; nothing is sent: the booking form is never submitted.
//
//   E2E_BASE=http://localhost:3000 node scripts/record-home-media.mjs <folder, absolute> [phone|web|stills]
//
// The app is a production build on a seeded, throw-away database (`pnpm run dev:seed-demos`), its clock fixed on a
// Wednesday (`APP_FIXED_NOW=2026-10-28T15:00:00Z`): the phone takes a time on the Friday. Needs Chromium for playwright-core and ffmpeg.
import { mkdirSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { ffmpeg, glide, listenScreencast, spanOf, writeConcatList } from "./lib/take.mjs";

const SHOP = "pattes-saint-henri";
/** The words each take looks for, in the page's language. */
export const WORDS = {
  fr: { day: /^ven\./, name: "Votre nom", client: "Client démo", agree: /^J'accepte que/ },
  en: { day: /^Fri/, name: "Your name", client: "Demo client", agree: /^I agree that/ },
};
/** The shop each trade's still shows, and the section brought to the top of it. */
export const TRADES = {
  coiffure: { slug: "cedre-ciseaux", section: "s_services" },
  entrainement: { slug: "studio-aubepine", section: "s_services" },
  promenade: { slug: SHOP, section: "s_visit" },
};
const TAKES = ["fr", "en"].flatMap((locale) => ["light", "dark"].map((theme) => ({ locale, theme })));

/** A context in a language and a theme, without the development band: the recordings show the product as its visitors see it. */
async function contextOf(browser, { locale, theme }, size) {
  const context = await browser.newContext({ ...size, locale: `${locale}-CA`, colorScheme: theme, bypassCSP: true });
  await context.addInitScript(() => {
    // Adopted, not added to the page: React owns the page's own elements and takes a foreign one out.
    const sheet = new CSSStyleSheet();
    sheet.replaceSync("[data-top-chrome]{display:none!important}::-webkit-scrollbar{display:none}");
    document.adoptedStyleSheets = [sheet];
  });
  return context;
}

/** The longest pause kept, in seconds: a longer one is the page waiting, not something to watch. */
const LONGEST_PAUSE = 1.5;

/** The same frames, each pause cut to the longest one kept. */
export function withoutWaits(frames) {
  let cut = 0;
  return frames.map((frame, i) => {
    cut += i > 0 ? Math.max(0, frame.t - frames[i - 1].t - LONGEST_PAUSE) : 0;
    return { ...frame, t: frame.t - cut };
  });
}

/** Records `play(page)` and writes the two videos, and the poster: the picture `play` asks for with `poster()`, else the first one. */
async function record({ browser, folder, name, take, size, start, play }) {
  const frames = [];
  const dir = path.join(folder, `frames-${name}`);
  mkdirSync(dir, { recursive: true });
  const context = await contextOf(browser, take, size);
  const page = await context.newPage();
  await page.goto(start, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  const file = (suffix) => path.join(folder, "loops", `${name}${suffix}`);
  const poster = () => page.screenshot({ path: file("-poster.jpg"), type: "jpeg", quality: 88 });
  await poster();
  const cdp = await listenScreencast(context, page, frames);
  const width = size.viewport.width * size.deviceScaleFactor;
  const height = size.viewport.height * size.deviceScaleFactor;
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 90, maxWidth: width, maxHeight: height });
  await play(page, poster);
  await cdp.send("Page.stopScreencast");
  await context.close();
  const kept = withoutWaits(frames);
  const input = ["-f", "concat", "-safe", "0", "-i", writeConcatList(kept, dir)];
  const video = [...input, "-vf", `fps=30,scale=${width}:${height}:flags=lanczos`, "-an"];
  ffmpeg([...video, "-c:v", "libx264", "-crf", "25", "-pix_fmt", "yuv420p", "-movflags", "+faststart", file(".mp4")]);
  ffmpeg([...video, "-c:v", "libvpx-vp9", "-crf", "36", "-b:v", "0", "-row-mt", "1", "-cpu-used", "4", file(".webm")]);
  rmSync(dir, { recursive: true, force: true });
  console.log(`${name}: ${spanOf(kept).toFixed(1)} s, ${kept.length} frames`);
}

/** Brings an element near the top of the window, moving as a person does. */
async function glideTo(page, locator, { top = 24, ms = 1500 } = {}) {
  const box = await locator.boundingBox();
  await glide(page, box.y - top, ms);
}

/** The client's phone: the shop, a service, a free time on Friday, then the name and the consent. The form is left there. */
async function playPhone(page, poster, locale) {
  const words = WORDS[locale];
  await page.waitForTimeout(1500);
  await glideTo(page, page.locator('[data-shop-key="s_services"]'));
  await page.waitForTimeout(700);
  await page.locator('a[href*="/service/"]:visible').nth(1).click();
  await page.waitForURL(/\/service\/[^/?]+(\?.*)?$/);
  await page.waitForTimeout(1300);
  await page.locator('a[href*="/slots"]').first().click();
  await page.waitForURL(/\/slots/);
  await page.waitForTimeout(700);
  await page
    .getByRole("link", { name: words.day })
    .or(page.getByRole("button", { name: words.day }))
    .click();
  await glideTo(page, page.locator("h1").first(), { ms: 900 });
  await page.waitForTimeout(500);
  await poster();
  await page.waitForTimeout(600);
  await page.locator('a[href*="/confirm?"]').nth(3).click();
  await page.waitForURL(/\/confirm\?/);
  await page.waitForTimeout(1300);
  const name = page.getByLabel(words.name, { exact: true });
  await glideTo(page, name, { top: 120, ms: 1200 });
  await name.click();
  await name.pressSequentially(words.client, { delay: 70 });
  await page.waitForTimeout(300);
  await page.getByRole("checkbox", { name: words.agree }).check();
  await page.waitForTimeout(1600);
}

/** The shop on a computer: its first screen, its services beside the booking card, then its areas and the map. */
async function playWeb(page) {
  await page.waitForTimeout(1800);
  await glideTo(page, page.locator('[data-shop-key="s_services"]'), { ms: 1800 });
  await page.waitForTimeout(1800);
  await glideTo(page, page.locator('[data-shop-key="s_visit"]'), { ms: 1600 });
  await page.waitForTimeout(2200);
}

async function still({ browser, folder, base, trade, take }) {
  const context = await contextOf(browser, take, { viewport: { width: 1280, height: 760 }, deviceScaleFactor: 2 });
  const page = await context.newPage();
  const { slug, section } = TRADES[trade];
  await page.goto(`${base}/${take.locale}/s/${slug}`, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  // Just under the first screen: what a client asks first stays in view above the section.
  await glideTo(page, page.locator(`[data-shop-key="${section}"]`), { top: 150, ms: 300 });
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1200);
  const name = `metier-${trade}-${take.locale}-${take.theme}.jpg`;
  await page.screenshot({ path: path.join(folder, "stills", name), type: "jpeg", quality: 82 });
  await context.close();
}

async function main() {
  const [folder, only] = process.argv.slice(2);
  const wants = (kind) => !only || only === kind;
  if (!folder) {
    throw new Error("usage: record-home-media.mjs <folder>");
  }
  const { chromium } = createRequire(import.meta.url)("playwright-core");
  const base = (process.env.E2E_BASE ?? "http://localhost:3000").replace(/\/$/, "");
  for (const name of ["loops", "stills"]) {
    mkdirSync(path.join(folder, name), { recursive: true });
  }
  const browser = await chromium.launch();
  try {
    for (const take of TAKES) {
      const slot = `${take.locale}-${take.theme}`;
      const common = { browser, folder, take, start: `${base}/${take.locale}/s/${SHOP}` };
      const phone = { viewport: { width: 390, height: 680 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
      const web = { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.25 };
      const play = (page, poster) => playPhone(page, poster, take.locale);
      await Promise.all([
        wants("phone") && record({ ...common, name: `phone-booking-${slot}`, size: phone, play }),
        wants("web") && record({ ...common, name: `web-shop-${slot}`, size: web, play: playWeb }),
      ]);
      const trades = wants("stills") ? Object.keys(TRADES) : [];
      await Promise.all(trades.map((trade) => still({ browser, folder, base, trade, take })));
    }
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
