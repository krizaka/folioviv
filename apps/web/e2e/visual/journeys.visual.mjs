// The main journeys of Folioviv, compared to their baselines (krizaka/.github#375), as the seeded cast (krizaka/.github#356:
// apps/web/scripts/seed-cast.mjs, CI-only credentials, never a real account): a client's way in (a shop's public page, a service,
// where booking starts) and the walker's own side.
import { readFileSync } from "node:fs";

import { auditRoutes } from "@krizaka/page-audit";
import { defineJourneyTests } from "@krizaka/page-audit/visual";
import { expect, test } from "@playwright/test";

import { A11Y, A11Y_WIDTHS, OPTIONS } from "../../../../scripts/check-overflow.mjs";

const BASE = process.env.VISUAL_BASE_URL ?? "http://localhost:3000";
const EMAIL = process.env.E2E_EMAIL ?? "lea.beaulieu@folioviv.test";
const PASSWORD = process.env.E2E_PASSWORD ?? "local-cast-password-0123";
const SHOP = "/fr/s/pattes-saint-henri";
// Rows are stamped with the day of the run: dates are masked, and the browser clock is the moment the seed finished.
const NOW = (() => {
  try {
    return readFileSync(new URL("../../../../.visual-now", import.meta.url), "utf8").trim();
  } catch {
    return undefined;
  }
})();
// Times and free slots follow the day; the map's tiles come from the network, so the map itself is masked.
const LIVE = ["time", ".maplibregl-map"];

/** Signs in through the form, as a person would; the session cookie is kept for the signed-in captures. */
async function signIn(page) {
  await page.goto(new URL("/fr/sign-in", BASE).toString());
  await page.locator("input[type=email]").first().fill(EMAIL);
  await page.locator("input[type=password]").first().fill(PASSWORD);
  await page.locator("form button[type=submit]").first().click();
  await page.waitForURL(/\/app(\/|\?|$)/, { timeout: 60_000 });
}

/** The first service the shop's page offers (its id is the seed's). */
async function firstService(page, { origin }) {
  await page.goto(new URL(SHOP, origin).toString());
  const href = await page.locator(`a[href*="${SHOP}/service/"]`).first().getAttribute("href");
  if (!href) throw new Error("no service on the seeded shop's page: is the cast seeded?");
  return href;
}

/** The last step of the booking path, signed in: the first free slot of the first service, taken in turn so two captures never book the same one. */
let slotTurn = 0;
async function freeSlot(page, { origin }) {
  const service = await firstService(page, { origin });
  // The service page's own link to the times carries the area and the person the shop travels with: follow it.
  await page.goto(new URL(service, origin).toString());
  const times = await page.locator('a[href*="/slots"]').first().getAttribute("href");
  await page.goto(new URL(times ?? `${service}/slots`, origin).toString());
  const slots = page.locator('a[href*="/confirm"]');
  await slots
    .first()
    .waitFor({ timeout: 30_000 })
    .catch(async () => {
      const seen = (
        (await page
          .locator("main")
          .first()
          .innerText()
          .catch(() => "")) || ""
      )
        .replace(/\s+/g, " ")
        .slice(0, 300);
      throw new Error(`no free slot at ${page.url()}: ${seen}`);
    });
  const href = await slots.nth(slotTurn++ % (await slots.count())).getAttribute("href");
  if (!href) throw new Error("no free slot on the seeded service: is the cast seeded?");
  return href;
}

defineJourneyTests({
  test,
  expect,
  base: BASE,
  signIn,
  ...(NOW ? { now: NOW } : {}),
  journeys: [
    { name: "landing", path: "/fr", mask: LIVE },
    { name: "shop-page", path: SHOP, mask: LIVE },
    { name: "service-booking", path: firstService, mask: LIVE },
    { name: "booking-confirm", path: freeSlot, session: true, mask: LIVE, viewports: ["desktop"] },
    { name: "sign-in", path: "/fr/sign-in" },
    { name: "walker-today", path: "/fr/app", session: true, mask: LIVE },
  ],
});

// The home's first impression (krizaka-internal#8651): the page audit and axe at a phone's width and a computer's, in both themes. The accessibility
// baseline of the repository is empty, so one finding is a failure.
test("the home at 390 and 1440 px, both themes", async () => {
  const problems = await auditRoutes({
    ...OPTIONS,
    base: BASE,
    routes: ["/fr", "/en"],
    widths: A11Y_WIDTHS,
    a11y: A11Y,
  });
  expect(problems).toEqual([]);
});
