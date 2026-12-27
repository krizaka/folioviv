// Journey: the public home (krizaka-internal#8075). The validated page on a real browser: the first screen of a phone, no page wider than its
// screen, every recording and still from the CDN in the reader's language and theme (and no other one asked for), the bar's anchors, the trades
// with the keyboard, stills only for a reader who asks for reduced motion, and the way in: « Sign in », then the person's own space
// (krizaka-internal#8487).
import { expect, test } from "@playwright/test";

import { signInAsDemoOwner } from "./demo-owner.mjs";

const LOCALES = ["fr", "en"];
const THEMES = ["light", "dark"];
const WORDS = {
  fr: {
    promise: "Vos clients y réservent seuls.",
    contact: "Nous contacter",
    closed: "En développement, sur invitation.",
    menu: "Menu",
    limits: "Ses limites",
  },
  en: {
    promise: "Your clients book on their own.",
    contact: "Contact us",
    closed: "In development, by invitation.",
    menu: "Menu",
    limits: "Its limits",
  },
};
const HOME_MEDIA = "/sites/folioviv/home/";
const TRADES = ["coiffure", "entrainement", "promenade"];

/** The validated home, in a language and on a system of the given theme: its promise is read first, so no test measures another page. */
async function openHome(page, locale, theme) {
  await page.emulateMedia({ colorScheme: theme });
  await page.goto(`/${locale}`);
  await expect(page.locator("h1")).toContainText(WORDS[locale].promise);
}

/** Every file of the home asked to the CDN, by name, with the answer it got. */
function watchMedia(page) {
  const files = new Map();
  page.on("request", (r) => {
    if (r.url().includes(HOME_MEDIA)) files.set(r.url().split(HOME_MEDIA)[1], files.get(r.url()) ?? null);
  });
  page.on("response", (r) => {
    if (r.url().includes(HOME_MEDIA)) files.set(r.url().split(HOME_MEDIA)[1], r.status());
  });
  return files;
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

test("every medium answers in the page's language and theme", async ({ browser, baseURL }) => {
  for (const locale of LOCALES) {
    for (const theme of THEMES) {
      const context = await browser.newContext({ baseURL, viewport: { width: 1440, height: 900 }, colorScheme: theme });
      const page = await context.newPage();
      const files = watchMedia(page);
      await page.goto(`/${locale}`, { waitUntil: "load" });
      await expect(page.locator("video")).toHaveCount(3); // the takes of the other theme are gone, not hidden
      await readToTheEnd(page);
      for (const name of TRADES.slice(1)) {
        await page.getByRole("tab").nth(TRADES.indexOf(name)).click();
        await expect.poll(() => [...files.keys()].some((f) => f.startsWith(`metier-${name}-`))).toBe(true);
      }
      await expect.poll(() => [...files.values()].filter((status) => status === null)).toEqual([]);
      const slot = `-${locale}-${theme}`;
      const names = [...files.keys()].map((file) => file.split(".")[0]);
      expect(names.filter((name) => !name.replace(/-poster$/, "").endsWith(slot))).toEqual([]);
      expect(new Set(names)).toEqual(
        new Set([
          ...["phone-booking", "web-shop", "mac-hours"].flatMap((loop) => [`${loop}${slot}`, `${loop}${slot}-poster`]),
          ...TRADES.map((trade) => `metier-${trade}${slot}`),
        ]),
      );
      for (const [file, status] of files) expect([200, 206, 304], file).toContain(status);
      const broken = await page
        .locator("main img")
        .evaluateAll((all) => all.filter((img) => !img.naturalWidth).map((i) => i.src));
      expect(broken).toEqual([]);
      await context.close();
    }
  }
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

test("the three trades open with the keyboard", async ({ browser, baseURL }) => {
  for (const [width, next] of [
    [390, "ArrowRight"],
    [1440, "ArrowDown"],
  ]) {
    const context = await browser.newContext({ baseURL, viewport: { width, height: 844 }, colorScheme: "light" });
    const page = await context.newPage();
    await page.goto("/fr", { waitUntil: "load" });
    await page.getByRole("tab").first().focus();
    for (const trade of TRADES) {
      const still = page.getByRole("tabpanel").locator("img");
      await expect(still).toHaveCount(1);
      await expect(still).toHaveAttribute("src", new RegExp(`/metier-${trade}-fr-light\\.`));
      await expect(page.getByRole("tab", { selected: true })).toBeFocused();
      await page.keyboard.press(next);
    }
    await context.close();
  }
});

test("reduced motion shows stills only", async ({ page }) => {
  const files = watchMedia(page);
  await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "light" });
  await page.goto("/fr", { waitUntil: "load" });
  await readToTheEnd(page);
  await expect(page.locator("video")).toHaveCount(0);
  await expect.poll(() => [...files.keys()].filter((f) => f.includes("-poster.")).length).toBe(3);
  expect([...files.keys()].filter((f) => /\.(webm|mp4)$/.test(f))).toEqual([]);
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
