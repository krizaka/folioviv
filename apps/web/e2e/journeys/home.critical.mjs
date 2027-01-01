// Journey: the public home (krizaka-internal#8651). The page on a real browser: the first screen of a phone, no page wider than its screen, a time
// taken with the keyboard, no recording and no picture asked for, the bar's anchors, and the way in: « Sign in », then the person's own space
// (krizaka-internal#8487).
import { expect, test } from "@playwright/test";

import { signInAsDemoOwner } from "./demo-owner.mjs";

const LOCALES = ["fr", "en"];
const THEMES = ["light", "dark"];
const WORDS = {
  fr: {
    promise: "Vos clients réservent seuls.",
    contact: "Nous contacter",
    closed: "En développement, sur invitation.",
    menu: "Menu",
    agenda: "Votre agenda",
  },
  en: {
    promise: "Your clients book on their own.",
    contact: "Contact us",
    closed: "In development, by invitation.",
    menu: "Menu",
    agenda: "Your agenda",
  },
};

/** The validated home, in a language and on a system of the given theme: its promise is read first, so no test measures another page. */
async function openHome(page, locale, theme) {
  await page.emulateMedia({ colorScheme: theme });
  await page.goto(`/${locale}`);
  await expect(page.locator("h1")).toContainText(WORDS[locale].promise);
}

/** Down to the end, one screen at a time, as a reader goes: what waits to be near the screen is asked for. */
async function readToTheEnd(page) {
  const screens = await page.evaluate(() => Math.ceil(document.body.scrollHeight / window.innerHeight));
  for (let n = 0; n <= screens; n += 1) {
    await page.evaluate((y) => window.scrollTo({ top: y * window.innerHeight, behavior: "instant" }), n);
    await page.waitForTimeout(150);
  }
}

test("the first screen on a phone holds the promise, the action and the closed state", async ({ page }) => {
  for (const locale of LOCALES) {
    await openHome(page, locale, "light");
    const hero = page.locator("main header");
    const contact = hero.getByRole("link", { name: WORDS[locale].contact });
    await expect(contact).toHaveCount(1);
    for (const part of [
      hero.locator("h1"),
      hero.locator(".kz-hero-lead"),
      contact,
      hero.getByText(WORDS[locale].closed),
    ]) {
      const box = await part.boundingBox();
      expect(box, `${locale}: drawn`).not.toBeNull();
      expect(box.y, `${locale}: under the top`).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height, `${locale}: above the fold`).toBeLessThanOrEqual(844);
    }
  }
});

test("nothing is wider than the screen", async ({ page }) => {
  for (const width of [360, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    for (const locale of LOCALES) {
      for (const theme of THEMES) {
        await openHome(page, locale, theme);
        await readToTheEnd(page);
        // `html` hides its own overflow, so each box is measured, but for what a frame crops on purpose.
        const wider = await page.evaluate(() => {
          const cropped = (el) => {
            for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
              if (getComputedStyle(p).overflowX !== "visible") return true;
            }
            return false;
          };
          return [...document.body.querySelectorAll("*")]
            .filter((el) => el.getBoundingClientRect().right > document.documentElement.clientWidth + 1)
            .filter((el) => getComputedStyle(el).visibility !== "hidden" && !cropped(el))
            .map((el) => `${el.tagName} ${el.className}`);
        });
        expect(wider, `${width} px, ${locale}, ${theme}`).toEqual([]);
      }
    }
  }
});

test("the home asks for no recording and no picture", async ({ page }) => {
  const asked = [];
  page.on("request", (r) => {
    if (r.resourceType() === "media" || r.url().includes("/sites/folioviv/home/")) asked.push(r.url());
  });
  await openHome(page, "fr", "light");
  await readToTheEnd(page);
  await expect(page.locator("main video, main img")).toHaveCount(0);
  expect(asked).toEqual([]);
});

test("an anchor lands below the bar", async ({ page }) => {
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    await openHome(page, "fr", "light");
    if (width === 390) await page.getByRole("button", { name: WORDS.fr.menu }).click();
    await page.locator('nav a[href="#limites"]:visible, [role=dialog] a[href="#limites"]:visible').first().click();
    const title = page.locator("#limites");
    await expect(title).toBeInViewport();
    await expect
      .poll(async () => {
        const bar = await page.locator("header").first().boundingBox();
        const box = await title.boundingBox();
        return box.y >= bar.y + bar.height && box.y < 844 / 2;
      })
      .toBe(true);
  }
});

test("a time taken with the keyboard lands in the agenda", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const locale of LOCALES) {
    await page.goto(`/${locale}`);
    const agenda = page.locator(".kz-booking-agenda");
    await expect(agenda).toContainText(WORDS[locale].agenda);
    await expect(agenda.locator("li")).toHaveCount(3); // the two of the day, and the one the page took by itself
    const last = page.locator(".kz-booking-shop button:enabled").last();
    const time = (await last.innerText()).trim();
    await last.focus();
    await page.keyboard.press("Enter");
    await expect(agenda.locator("li").last()).toContainText(time);
    await expect(agenda.locator("li")).toHaveCount(4);
  }
});

test("the home leads a visitor to sign-in, and a signed-in person to their space", async ({ page, context }) => {
  await page.clock.install();
  await openHome(page, "fr", "light");
  await page.getByRole("button", { name: WORDS.fr.menu }).click();
  await expect(page.getByRole("link", { name: "Se connecter" })).toHaveAttribute("href", "/fr/sign-in");

  // They sign in from another tab, then come back to this one: the open home knows them.
  const other = await context.newPage();
  await signInAsDemoOwner(other);
  await other.close();
  await page.clock.fastForward("01:00");
  await page.evaluate(() => window.dispatchEvent(new Event("visibilitychange")));
  await expect(page.getByRole("button", { name: "Compte" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Se connecter" })).toHaveCount(0);
  await page.getByRole("link", { name: "Ouvrir l'app" }).click();
  await page.waitForURL(/\/fr\/app\/[^/?]+/, { timeout: 60_000 });

  // Opened again, the home is their space at once.
  await page.goto("/fr");
  await expect(page).toHaveURL(/\/fr\/app(\/|\?|$)/);
});
