// Journey: the public home (krizaka-internal#8849). The page on a real browser: the first screen of a phone, no page wider than its screen, a time
// taken by touch and with the keyboard, two still photos of its own and no film asked for, the action held in reach, the bar's anchors, and the
// way in: « Sign in », then the person's own space (krizaka-internal#8487).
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
    agenda: "Jeudi, chez Théo",
    you: "Vous",
  },
  en: {
    promise: "Your clients book on their own.",
    contact: "Contact us",
    closed: "In development, by invitation.",
    menu: "Menu",
    agenda: "Thursday, at Théo’s",
    you: "You",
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
    // On a phone the promise is read on the photo; the `h1` says the same words to a screen reader.
    const promise = hero.locator(".fv-shot-title");
    await expect(promise).toBeVisible();
    for (const part of [promise, hero.locator(".fv-lead"), contact, hero.getByText(WORDS[locale].closed)]) {
      const box = await part.boundingBox();
      expect(box, `${locale}: drawn`).not.toBeNull();
      expect(box.y, `${locale}: under the top`).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height, `${locale}: above the fold`).toBeLessThanOrEqual(844);
    }
  }
});

test("the title on the photo and each booking hold on one line, inside their box, under the coach's face", async ({
  page,
}) => {
  const measure = () =>
    page.evaluate(() => {
      const spills = (e) => e.scrollWidth > e.clientWidth;
      const box = (e) => e.getBoundingClientRect();
      const notice = document.querySelector(".fv-notice");
      const when = document.querySelector(".fv-notice-when");
      const shot = box(document.querySelector(".fv-shot"));
      return {
        spilled: [...document.querySelectorAll(".fv-shot-title span"), when].filter(spills).length,
        inside:
          box(when).right <= box(notice).right && box(notice).right <= shot.right && box(notice).left >= shot.left,
        low: (box(notice).top - shot.top) / shot.height, // the face is in the upper half of the photo
      };
    });
  for (const width of [360, 390, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    for (const locale of LOCALES) {
      await openHome(page, locale, "light");
      for (const which of ["first", "second"]) {
        if (which === "second") await page.locator(".fv-notice[data-swap]").waitFor(); // the longer one takes the place
        const seen = await measure();
        const where = `${locale} at ${width} px, ${which} booking`;
        expect(seen.spilled, where).toBe(0);
        expect(seen.inside, where).toBe(true);
        expect(seen.low, where).toBeGreaterThan(0.5);
      }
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

test("the home asks for two still photos of its own, and no film", async ({ page }) => {
  const asked = [];
  page.on("request", (r) => {
    if (r.resourceType() === "media" || r.resourceType() === "image")
      asked.push({ kind: r.resourceType(), url: new URL(r.url()) });
  });
  await openHome(page, "fr", "light");
  await readToTheEnd(page);
  await expect(page.locator("video, audio, iframe")).toHaveCount(0);
  const photos = page.locator("main img");
  await expect(photos).toHaveCount(2);
  for (const photo of await photos.all()) {
    expect(await photo.evaluate((img) => img.complete && img.naturalWidth > 0), "the photo is drawn").toBe(true);
    expect(await photo.getAttribute("alt")).not.toBe("");
  }
  expect(asked.filter((r) => r.kind === "media")).toEqual([]);
  const own = new URL(page.url()).origin;
  const photosAsked = asked.filter((r) => r.url.pathname.startsWith("/home/"));
  expect(photosAsked.map((r) => r.url.origin)).toEqual([own, own]); // one file per photo, never two sizes of the same
  expect(asked.filter((r) => r.url.origin !== own).map((r) => r.url.href)).toEqual([]);
});

test("on a phone a taken time passes to the shop's side", async ({ page }) => {
  for (const locale of LOCALES) {
    await openHome(page, locale, "light");
    const pair = page.locator(".fv-pair");
    await expect(pair).toHaveAttribute("data-side", "client");
    const agenda = pair.locator(".fv-agenda");
    await expect(agenda).toBeHidden(); // one side at a time
    const time = (await pair.locator(".fv-times button:enabled").first().innerText()).trim();
    const free = pair.locator(".fv-times").getByRole("button", { name: time, exact: true });
    await free.scrollIntoViewIfNeeded();
    await free.tap();
    await expect(free).toBeDisabled();
    await expect(pair).toHaveAttribute("data-side", "shop"); // by itself: the reader pressed nothing else
    await expect(agenda).toBeVisible();
    const landed = agenda.locator("li[data-landed]");
    await expect(landed).toContainText(time);
    await expect(landed).toContainText(WORDS[locale].you);
    await expect(agenda.locator("li")).toHaveCount(3);
    await expect(agenda.locator("li").nth(1)).toHaveAttribute("data-landed", ""); // at its place in the day, between the two
  }
});

test("the held action hides while the first one is visible", async ({ page }) => {
  for (const locale of LOCALES) {
    await openHome(page, locale, "light");
    const first = page.locator("#hero-actions").getByRole("link", { name: WORDS[locale].contact });
    const held = page.locator(".fv-held > div");
    // What `check:hydration` counts: the primary actions the browser renders. The bar that has left renders none.
    const rendered = () =>
      page.evaluate(() => [...document.querySelectorAll("[data-primary]")].filter((e) => e.checkVisibility()).length);
    await expect(first).toBeInViewport();
    await expect(held).not.toBeInViewport();
    await expect.poll(rendered).toBe(1);
    await page.locator("#heures").scrollIntoViewIfNeeded();
    await expect(first).not.toBeInViewport();
    await expect(held).toBeInViewport();
    await expect(held.getByRole("link", { name: WORDS[locale].contact })).toBeVisible();
    // At the end the closing panel says the same action: the held one leaves again.
    await page.locator("#contact").scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
    await expect(held).not.toBeInViewport();
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await expect(held).not.toBeInViewport();
    await expect.poll(rendered).toBe(1);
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

test("a time taken with the keyboard lands in the agenda", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const locale of LOCALES) {
    await page.goto(`/${locale}`);
    const pair = page.locator(".fv-pair");
    const agenda = pair.locator(".fv-agenda");
    await expect(agenda.locator("li")).toHaveCount(2); // the two of the day: the page takes none by itself
    const last = pair.locator(".fv-times button:enabled").last();
    const time = (await last.innerText()).trim();
    await last.focus();
    await page.keyboard.press("Enter");
    await expect(pair.getByRole("heading", { name: WORDS[locale].agenda })).toBeFocused(); // the keyboard follows the booking to the agenda
    await expect(agenda.locator("li").last()).toContainText(time);
    await expect(agenda.locator("li")).toHaveCount(3);
    // « another time » gives the keyboard back to the times.
    await pair.locator(".fv-again").press("Enter");
    await expect(agenda.locator("li")).toHaveCount(2);
    await expect(pair.locator(".fv-times button:enabled").first()).toBeFocused();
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
