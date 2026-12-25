// Journey: the theme follows the reader's system until they choose (krizaka-internal#8074). A first visit is light on a light system and dark on a
// dark one, on the home and on the 404 of an unknown address (it has its own document), under a shop too, where only a script that carries the
// response's nonce runs; a choice made with the theme button stays on the next visit.
import { expect, test } from "@playwright/test";

const LIGHT = /(^|\s)light(\s|$)/; // @krizaka/ui draws the light theme with this class on <html>, the dark one without it

async function expectTheme(page, theme) {
  const root = page.locator("html");
  if (theme === "light") await expect(root).toHaveClass(LIGHT);
  else await expect(root).not.toHaveClass(LIGHT);
}

/** The next visit: the page is loaded again, on a system of the given theme. */
async function visitOn(page, system, path = "/fr") {
  await page.emulateMedia({ colorScheme: system });
  await page.goto(path);
  await expect(page.locator("h1").first()).toBeVisible();
}

/** One press of the theme button, in the phone's menu as a reader reaches it. */
async function pressThemeButton(page) {
  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("button", { name: "Thème" }).click();
}

test("the first visit follows the system", async ({ page }) => {
  for (const path of ["/fr", "/fr/nope", "/fr/s/pattes-saint-henri/nope"]) {
    for (const system of ["light", "dark"]) {
      await visitOn(page, system, path);
      await expectTheme(page, system);
    }
  }
});

test("a chosen theme wins over the system", async ({ page }) => {
  await visitOn(page, "light");
  await expectTheme(page, "light");
  await pressThemeButton(page); // system → dark
  await expectTheme(page, "dark");
  await visitOn(page, "light");
  await expectTheme(page, "dark");

  await pressThemeButton(page); // dark → light
  await expectTheme(page, "light");
  await visitOn(page, "dark");
  await expectTheme(page, "light");
});
