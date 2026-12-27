// Journey: a shop page opens on the shop, its services and a free time (krizaka-internal#7390). Measured in the browser, on the seeded
// dog walker, without the development band: what is on the first screen, the order of the page, what the sticky bar says and never covers.
import { expect, test } from "@playwright/test";

import { expectWhollyOnScreen, openShop, sectionKeys } from "./first-screen.mjs";

const SLUG = "pattes-saint-henri";
const PHONE = { width: 390, height: 844 };
const hero = (page) => page.locator("[data-hero-actions]").getByRole("link", { name: "Réserver" });
const bar = (page) => page.locator("main .sticky.bottom-0").last();

test("the name, a price and « Réserver » are on the first screen, and the services begin there", async ({ page }) => {
  await openShop(page, SLUG, PHONE);
  await expectWhollyOnScreen(page.getByRole("heading", { level: 1 }), "the name");
  await expectWhollyOnScreen(hero(page), "« Réserver »");
  const price = page.locator("[data-first] dd").filter({ hasText: "$" });
  await expectWhollyOnScreen(price, "the first price");
  await expectWhollyOnScreen(page.locator('[data-shop-key*="services"] h2'), "the title of the services");
  await expect(page.locator('[data-shop-key*="services"] li').first()).toContainText("$");
});

test("past the hero, the bar gives the next free time and « Réserver », and covers no focused control", async ({
  page,
}) => {
  await openShop(page, SLUG, PHONE);
  await expect(bar(page), "one « Réserver » at a time").toHaveAttribute("inert", "");
  await page.locator("main h2").nth(1).scrollIntoViewIfNeeded();
  await page.mouse.wheel(0, PHONE.height);
  await expect(bar(page)).not.toHaveAttribute("inert", "");
  await expect(bar(page)).toContainText(/\d{1,2}\sh/);
  await expect(bar(page).getByRole("link", { name: "Réserver" })).toBeVisible();

  const links = await page.locator("main a[href]:visible, main button:visible").count();
  await page.evaluate(() => window.scrollTo(0, 0));
  for (let n = 0; n < links; n += 1) {
    await page.keyboard.press("Tab");
    const hidden = await page.evaluate(() => {
      const el = document.activeElement;
      const pinned = [...document.querySelectorAll("main .sticky.bottom-0")].at(-1);
      if (!el || !pinned || pinned.inert || pinned.contains(el)) {
        return null;
      }
      const [r, b] = [el.getBoundingClientRect(), pinned.getBoundingClientRect()];
      return r.height > 0 && r.top >= b.top && r.bottom <= b.bottom ? el.textContent : null;
    });
    expect(hidden, "a focused control is never wholly under the bar").toBeNull();
  }
});

for (const width of [390, 768, 1440]) {
  test(`services come before the photos and the map at ${width} px, and nothing is wider than the screen`, async ({
    page,
  }) => {
    await openShop(page, SLUG, { width, height: 900 });
    const keys = await sectionKeys(page);
    const services = keys.findIndex((key) => key.includes("services"));
    const later = keys.findIndex((key) => /photos|gallery|visit|zones/.test(key));
    expect(services, `the services are drawn: ${keys.join(", ")}`).toBeGreaterThan(-1);
    expect(later, `the photos or the map are drawn: ${keys.join(", ")}`).toBeGreaterThan(-1);
    expect(services, keys.join(", ")).toBeLessThan(later);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}
