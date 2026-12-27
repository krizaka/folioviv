// Journey: the owner's day (krizaka-internal#1938, guard for #1907/#1908). The shop owner (the seeded cast, CI-only credentials, never a real
// account) signs in and meets her day: the home is today's appointments and ONE primary action. Demo data only.
import { expect, test } from "@playwright/test";

import { DEMO_OWNER_EMAIL as EMAIL, DEMO_OWNER_PASSWORD as CAST_WORD } from "./demo-owner.mjs";

test("owner day: sign in, today is the home, one primary action", async ({ page }) => {
  await page.goto("/fr/sign-in");
  await page.locator("input[type=email]").first().fill(EMAIL);
  await page.locator("input[type=password]").first().fill(CAST_WORD);
  await page.locator("form button[type=submit]").first().click();
  await page.waitForURL(/\/app(\/|\?|$)/, { timeout: 60_000 });
  await page.waitForLoadState("load");
  await expect(page.locator("main").first()).toBeVisible();
  // One primary action on the day, not a row of equal buttons.
  await expect(page.locator("[data-primary]")).toHaveCount(1);
  await expect(page.locator("[data-primary]").first()).toBeVisible();
  const primary = ((await page.locator("[data-primary]").first().textContent()) ?? "").trim();
  expect(primary.length, "the primary action says what it does").toBeGreaterThan(3);

  // krizaka-internal#8353: a menu locks the scroll; on a scrolled page the bar and its menu left the screen (`overflow-x: hidden` on html).
  await test.step("on a scrolled page, the account menu opens on the screen, under its bar", async () => {
    await page.waitForURL(/\/app\/[^/]+\/today/); // the shop's own address: `/app` redirects to it, back at the top
    await expect.poll(() => page.evaluate(() => (scrollTo(0, 400), scrollY))).toBeGreaterThan(200);
    await page.locator('header button[aria-haspopup="menu"]').last().click();
    await expect(page.getByRole("menu")).toBeVisible();
    await expect(page.locator("body")).toHaveCSS("overflow-y", "hidden"); // the lock is on: only now can the bar leave
    const topOf = async (locator) => (await locator.boundingBox())?.y;
    expect(await topOf(page.locator("header").first()), "the bar stays at the top").toBeGreaterThanOrEqual(0);
    expect(await topOf(page.getByRole("menu")), "the menu is on the screen").toBeGreaterThan(0);
  });
});
