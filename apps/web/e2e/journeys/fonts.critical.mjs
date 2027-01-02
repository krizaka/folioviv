// Journey: a first visitor reads the site and a shop in the brand's faces, on a slow network too (krizaka-internal#8710). The font files are
// held back until the page is painted, then released: what is drawn is read from the browser, and so is how far the page moved.
import { expect, test } from "@playwright/test";

const SIZES = [
  { width: 390, height: 844 },
  { width: 1440, height: 900 },
];
const PAGES = ["/fr", "/fr/s/pattes-saint-henri", "/fr/s/cedre-ciseaux"];
const HOME = { title: "main .fv-shot-title", text: "main .fv-lead" };
const TITLE = "Plus Jakarta Sans";
const TEXT = "Atkinson Hyperlegible Next";
const LIMIT = 0.1; // the layout shift of a good score in Core Web Vitals

/** Opens a page as a first visitor whose fonts are late; `release` lets them arrive and waits until the page has settled on them. */
async function openWithLateFonts(page, path, size) {
  let open;
  const gate = new Promise((done) => {
    open = done;
  });
  await page.route(/\.woff2(\?|$)/, async (route) => {
    await gate;
    await route.continue();
  });
  await page.addInitScript(() => {
    window.shifted = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        window.shifted += entry.hadRecentInput ? 0 : entry.value;
      }
    }).observe({ type: "layout-shift", buffered: true });
  });
  await page.setViewportSize(size);
  await page.goto(path, { waitUntil: "domcontentloaded" });
  await page.locator("h1").first().waitFor();
  await page.waitForFunction(() => performance.getEntriesByName("first-contentful-paint").length > 0);
  await page.waitForTimeout(1000); // past the 100 ms a face has to show under `optional`
  return async () => {
    open();
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(1000); // the entrance of the page and what the swap moves
  };
}

/** The families the browser really drew an element's first words with (the element that holds the words, below its layout spans). */
async function facesOf(page, selector) {
  await page.evaluate((wanted) => {
    document.querySelector("[data-measured]")?.removeAttribute("data-measured");
    const words = document.createTreeWalker(document.querySelector(wanted), NodeFilter.SHOW_TEXT);
    while (words.nextNode() && !words.currentNode.data.trim()); // the first text that is not blank
    words.currentNode.parentElement.dataset.measured = "";
  }, selector);
  const devtools = await page.context().newCDPSession(page);
  await devtools.send("DOM.enable");
  await devtools.send("CSS.enable");
  const { root } = await devtools.send("DOM.getDocument");
  const { nodeId } = await devtools.send("DOM.querySelector", { nodeId: root.nodeId, selector: "[data-measured]" });
  const { fonts } = await devtools.send("CSS.getPlatformFontsForNode", { nodeId });
  await devtools.detach();
  expect(fonts, `${selector} is drawn with a face`).not.toHaveLength(0);
  return fonts.map((font) => font.familyName).join(", ");
}

test("the brand's faces appear when they arrive", async ({ page }) => {
  const release = await openWithLateFonts(page, PAGES[0], SIZES[0]);
  // The home on a phone, as its reader sees it (krizaka-internal#8849): the title is the one drawn on the photo (the `h1` says the
  // same words to a screen reader, in a box nothing is drawn in), and the text is the lead under it.
  expect(await facesOf(page, HOME.title), "the title is read before its face arrives").not.toContain(TITLE);
  await release();
  expect(await facesOf(page, HOME.title)).toContain(TITLE);
  expect(await facesOf(page, HOME.text)).toContain(TEXT);
});

test("a late face moves the page by at most 0.1", async ({ browser }) => {
  for (const path of PAGES) {
    for (const size of SIZES) {
      const visitor = await browser.newContext(); // a first visit each time: nothing in the cache
      const page = await visitor.newPage();
      const release = await openWithLateFonts(page, path, size);
      await release();
      const shifted = await page.evaluate(() => window.shifted);
      console.log(`${path} at ${size.width} px: layout shift ${shifted.toFixed(4)}`);
      expect.soft(shifted, `${path} at ${size.width} px`).toBeLessThanOrEqual(LIMIT);
      await visitor.close();
    }
  }
});
