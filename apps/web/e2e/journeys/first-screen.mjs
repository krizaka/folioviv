// What the shop page's journeys measure (krizaka-internal#7390, #8249): positions in the window, without the development band.
import { expect } from "@playwright/test";

/** Opens a shop at a size, as production shows it: the band above the page (`[data-top-chrome]`) is not part of what is measured. */
export async function openShop(page, slug, size) {
  await page.setViewportSize(size);
  const response = await page.goto(`/fr/s/${slug}`);
  expect(response.status(), `/fr/s/${slug} is a shop, not an error page`).toBe(200);
  await page.locator("h1").first().waitFor();
  await page.evaluate(() => {
    for (const band of document.querySelectorAll("[data-top-chrome]")) {
      band.style.display = "none"; // hidden, not removed: React owns it, and a page that loses it before it is ready breaks
    }
    window.scrollTo(0, 0);
  });
  await page.evaluate(() => document.fonts.ready);
}

/** True when one of the elements is whole in the window, with nothing drawn over its middle. Read at once: one that hides meanwhile is not waited for. */
export async function isWhollyOnScreen(locator) {
  return locator.evaluateAll((all) =>
    all.some((el) => {
      const r = el.getBoundingClientRect();
      const inside =
        r.height > 0 && r.top >= 0 && r.bottom <= window.innerHeight && r.left >= 0 && r.right <= window.innerWidth;
      if (!inside) {
        return false;
      }
      const over = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return over !== null && (el.contains(over) || over.contains(el));
    }),
  );
}

/** The same, given the time a page takes to settle (its entrance, its script): the element is on the screen, whole, without a scroll. */
export async function expectWhollyOnScreen(locator, what) {
  await expect(locator, what).toBeVisible();
  await expect.poll(() => isWhollyOnScreen(locator), { message: `${what}: whole, on the first screen` }).toBe(true);
}

/**
 * Every fixed or sticky element drawn over a section title, one line each. Each title is brought to the top, the middle and the bottom of
 * the window; what is drawn over its words is read from the paint order, so a bar of no height with a floating child counts too.
 */
export async function titlesCovered(page) {
  return page.evaluate(async () => {
    const visible = (el) =>
      el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !el.closest("[inert]");
    const frame = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    const pinnedAround = (el) => {
      for (let at = el; at && at !== document.body; at = at.parentElement) {
        if (["fixed", "sticky"].includes(getComputedStyle(at).position)) {
          return at;
        }
      }
      return null;
    };
    const wordsOf = (title) => {
      const range = document.createRange();
      range.selectNodeContents(title);
      return range.getBoundingClientRect();
    };
    const pinnedOver = (title) => {
      const words = wordsOf(title);
      const y = words.top + words.height / 2;
      const above = [0.02, 0.5, 0.98].flatMap((part) => {
        const stack = document.elementsFromPoint(words.left + words.width * part, y);
        return stack.slice(0, Math.max(0, stack.indexOf(title)));
      });
      const pinned = above.map(pinnedAround).filter((el) => el && !el.contains(title));
      return [...new Set(pinned)];
    };
    const found = [];
    for (const title of [...document.querySelectorAll("main h2")].filter(visible)) {
      for (const [place, offset] of [
        ["top", 4],
        ["middle", window.innerHeight / 2],
        ["bottom", window.innerHeight - title.offsetHeight - 4],
      ]) {
        window.scrollBy({ top: title.getBoundingClientRect().top - offset, behavior: "instant" });
        await frame();
        for (const el of pinnedOver(title)) {
          found.push(`« ${title.textContent} » at the ${place}, under <${el.tagName.toLowerCase()}>`);
        }
      }
    }
    return found;
  });
}

/** The sections of the page in the order they are drawn, by key. */
export const sectionKeys = (page) =>
  page.locator("main [data-shop-key]").evaluateAll((all) =>
    all
      .map((el) => ({ key: el.dataset.shopKey, top: el.getBoundingClientRect().top }))
      .sort((a, b) => a.top - b.top)
      .map((section) => section.key),
  );
