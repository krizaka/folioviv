// Journey: a click answers at once (krizaka-internal#3945). Three clicks of the public path, each timed twice: click → the address changes (the
// destination's frame is on screen: the router committed, a loading boundary or a prefetched payload answered) and click → its content is visible.
// The numbers are printed (the proof reads them); the budgets are loose on purpose, a CI runner is slow: they catch a frozen screen (a redirect hop,
// a payload awaited with no frame), not a few tens of milliseconds.
import { expect, test } from "@playwright/test";

const FIRST_FRAME_BUDGET_MS = 1500;
const CONTENT_BUDGET_MS = 6000;
// The service page has no loading boundary yet (krizaka-internal#3946): the router commits only once the server has rendered the whole page, so its
// first frame is its content (0.7-1.4 s locally, more on a runner). It keeps the content budget until #3946 gives it a frame, then the frame budget.
const NO_BOUNDARY_FRAME_BUDGET_MS = CONTENT_BUDGET_MS;

async function timedClick(page, label, click, landing, content, frameBudget = FIRST_FRAME_BUDGET_MS) {
  const t0 = Date.now();
  await click();
  await page.waitForURL(landing, { timeout: 30_000, waitUntil: "commit" });
  const frame = Date.now() - t0;
  await expect(content).toBeVisible({ timeout: 30_000 });
  const done = Date.now() - t0;
  console.log(`click-answers ${label}: first frame ${frame} ms, content ${done} ms`);
  expect(frame, `${label}: first frame`).toBeLessThan(frameBudget);
  expect(done, `${label}: content`).toBeLessThan(CONTENT_BUDGET_MS);
}

test("the guide → Explorer → a shop → a service answer at once", async ({ page }) => {
  // The home links no closed door (krizaka-internal#8075): the path starts on a page whose bar still has Explorer.
  await page.goto("/fr/docs");
  await expect(page.locator("main").first()).toBeVisible();
  // The journeys run at phone width: Explorer is in the menu, as for a visitor on a phone. Open it first (outside the timing), then click the
  // link that is on screen; the bar's own Explorer link is in the DOM but hidden, and clicking it waits until the test times out.
  await page.getByRole("button", { name: "Menu" }).click();
  const explorer = page.locator('a[href$="/fr/explore"]:visible').first();
  await expect(explorer).toBeVisible();

  await timedClick(
    page,
    "the guide → Explorer",
    () => explorer.click(),
    /\/fr\/explore/,
    page.getByTestId("explore-list").locator("li").first(),
  );

  await timedClick(
    page,
    "Explorer → a shop",
    () => page.getByTestId("explore-list").locator("li a").first().click(),
    /\/fr(\/s\/[^/]+)?\/?$/,
    page.locator('main a[href*="/service/"]').first(),
  );

  await timedClick(
    page,
    "a shop → a service",
    () => page.locator('main a[href*="/service/"]').first().click(),
    /\/service\//,
    page.locator("main").first(),
    NO_BOUNDARY_FRAME_BUDGET_MS,
  );
});
