// Journey: shop-base-design (krizaka-internal#8249). A shop page answers where, how much and when on its first screen, in the shop's name.
// Measured in the browser on the seeded demo shops, without the development band.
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
