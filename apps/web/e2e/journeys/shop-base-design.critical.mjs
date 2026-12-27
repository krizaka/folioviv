// Journey: shop-base-design (krizaka-internal#8249). A shop page answers where, how much and when on its first screen, in the shop's name.
// Measured in the browser on the seeded demo shops, without the development band.
import { createRequire } from "node:module";

import { expect, test } from "@playwright/test";

import { expectWhollyOnScreen, isWhollyOnScreen, openShop, titlesCovered } from "./first-screen.mjs";

const DEMO_SHOPS = ["pattes-saint-henri", "cedre-ciseaux", "encre-vive", "ferland-conseil"];
const book = (page) => page.locator("main").getByRole("link", { name: "Réserver", exact: true });

test("the name, the three answers and « Réserver » are above the fold of a 390 × 844 phone", async ({ page }) => {
  await openShop(page, "pattes-saint-henri", { width: 390, height: 844 });
  await expectWhollyOnScreen(page.getByRole("heading", { level: 1 }), "the name");
  const terms = page.locator('[data-variant="identity"] dt');
  await expect(terms).toHaveText(["Où", "Combien", "Quand"]);
  for (const answer of await page.locator('[data-variant="identity"] dd').all()) {
    await expect(answer).not.toBeEmpty();
    await expectWhollyOnScreen(answer, await answer.innerText());
  }
  await expectWhollyOnScreen(book(page).first(), "« Réserver »");
});

test("« Réserver » is reachable without scrolling on a 360 × 740 phone, in the hero or in the bar", async ({
  page,
}) => {
  await openShop(page, "pattes-saint-henri", { width: 360, height: 740 });
  await expect
    .poll(async () => {
      const seen = await Promise.all((await book(page).all()).map(isWhollyOnScreen));
      return seen.includes(true);
    })
    .toBe(true);
});

for (const slug of DEMO_SHOPS) {
  test(`nothing pinned covers a section title of ${slug} at 1440 px`, async ({ page }) => {
    await openShop(page, slug, { width: 1440, height: 900 });
    expect(await page.locator("main h2").count()).toBeGreaterThan(1);
    expect(await titlesCovered(page)).toEqual([]);
  });
}

const AXE = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
const PHONE = { width: 390, height: 844 };

for (const slug of DEMO_SHOPS) {
  test(`${slug} takes at most six phone screens, and asks for no map before « Voir la carte » is pressed`, async ({
    page,
  }) => {
    const maps = [];
    page.on("request", (request) => /maplibre|pmtiles/.test(request.url()) && maps.push(request.url()));
    await openShop(page, slug, PHONE);
    await page.waitForLoadState("networkidle");
    expect(await page.evaluate(() => document.documentElement.scrollHeight / window.innerHeight)).toBeLessThanOrEqual(
      6,
    );
    expect(maps).toEqual([]);
  });

  test(`${slug} has no accessibility violation (WCAG 2.2 AA) at 390 and 1440 px, in both themes`, async ({
    browser,
  }) => {
    const context = await browser.newContext({ bypassCSP: true, reducedMotion: "reduce" });
    const page = await context.newPage();
    for (const size of [PHONE, { width: 1440, height: 900 }]) {
      for (const colorScheme of ["light", "dark"]) {
        await page.emulateMedia({ colorScheme });
        await openShop(page, slug, size);
        await page.addScriptTag({ path: AXE });
        const found = await page.evaluate(async () => {
          const { violations } = await globalThis.axe.run(document, {
            runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
          });
          return violations.map((v) => `${v.id}: ${v.nodes.map((node) => node.target).join(", ")}`);
        });
        expect(found, `${size.width} px, ${colorScheme}`).toEqual([]);
      }
    }
    await context.close();
  });
}
