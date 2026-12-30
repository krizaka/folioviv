import { describe, expect, it } from "vitest";

import { logShopPageFallback } from "./shop-page-fallback";

describe("the shop page fallback log", () => {
  it("a fallback is logged once without the page's words", () => {
    const lines: string[] = [];
    logShopPageFallback(
      "shop-1",
      { fallback: "archived", unreadable: [{ version: 3, paths: ["sections.0.variant", "schema"] }] },
      (line) => lines.push(line),
    );
    expect(lines).toHaveLength(1);
    expect(JSON.parse(lines[0] ?? "")).toEqual({
      event: "shop_page_fallback",
      shopId: "shop-1",
      fallback: "archived",
      unreadable: [{ version: 3, paths: ["sections.0.variant", "schema"] }],
    });
  });

  it("a page read as stored logs nothing", () => {
    const lines: string[] = [];
    logShopPageFallback("shop-1", { fallback: null, unreadable: [] }, (line) => lines.push(line));
    expect(lines).toEqual([]);
  });
});
