import { DEMO_SHOP_SLUGS } from "@folioviv/core";
import { shopStarters } from "@krizaka/ui/shop";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { DEMO_PAGES, refreshWalkerShop, seedDemoPages } from "./demo-shop-page";
import { DEMO_SHOPS, seedDemoShops } from "./demo-shops";
import { SAINT_HENRI } from "./seed-walker";
import { publicShop } from "./service-shop";
import { accounts, shops } from "./schema";
import { publishedShopPage, publishShopPageDraft, saveShopPageDraft, shopPageVersionsOf } from "./shop-page-versions";
import { freshDatabase } from "./test/db";

let t: Awaited<ReturnType<typeof freshDatabase>>;
beforeAll(async () => {
  t = await freshDatabase();
});
afterAll(async () => t.drop());

describe("the demo shops' page (folioviv#403, #404)", () => {
  it("holds the 18 generated photos: a cover and a gallery per shop, every one with its alt text in both languages, no two the same", () => {
    const all = DEMO_PAGES.flatMap((d) => [d.cover, ...d.gallery]);
    expect(all).toHaveLength(18);
    expect(new Set(all.map((s) => s.url)).size).toBe(all.length);
    for (const s of all) {
      expect(s.url).toMatch(
        /^https:\/\/krizaka-assets\.b-cdn\.net\/sites\/folioviv\/demo\/[a-z-]+\.[0-9a-f]{10}\.webp$/,
      );
      expect(s.altFr?.length).toBeGreaterThan(5);
      expect(s.altEn?.length).toBeGreaterThan(5);
    }
  });

  it("gives the mosaic to one demo only: the salon, the dog walker keeps its starter's gallery", () => {
    expect(DEMO_PAGES.filter((d) => d.galleryVariant === "mosaic").map((d) => d.slug)).toEqual(["cedre-ciseaux"]);
  });

  it("starts the salon and the dog walker on the base page of their trade", () => {
    expect(DEMO_PAGES.map((d) => [d.slug, d.starter])).toEqual([
      ["cedre-ciseaux", "baseStudio"],
      ["pattes-saint-henri", "baseAtHome"],
    ]);
  });

  it("are the shops whose page says « demo shop »: the four of the showcase, by the address their seed gives them", () => {
    const seeded = [...DEMO_SHOPS.map((d) => d.shop.slug), SAINT_HENRI.shop.slug];
    expect([...DEMO_SHOP_SLUGS].sort((a, b) => a.localeCompare(b))).toEqual(seeded.sort((a, b) => a.localeCompare(b)));
  });

  it("puts the photos on the shop and publishes its document once; a second run changes nothing", async () => {
    await seedDemoShops(t.db);
    const first = await seedDemoPages(t.db);
    expect(first.map((p) => p.slug)).toEqual(["cedre-ciseaux"]);
    expect(first[0]).toMatchObject({ photos: 10, published: true });
    const shop = (await publicShop(t.db, "cedre-ciseaux"))!;
    expect(shop.media.cover?.url).toContain("salon-cover");
    expect(shop.media.gallery).toHaveLength(9);
    expect((await publishedShopPage(t.db, shop.shop.id)).page.preset.id).toBe("salon-vitrine");
    // The salon shows the mosaic (folioviv#481), so the dev seed and the deployed demo draw it; the page is otherwise its starter.
    const gallery = (await publishedShopPage(t.db, shop.shop.id)).page.sections.filter(
      (section) => section.type === "gallery",
    );
    expect(gallery.map((section) => section.variant)).toEqual(["mosaic"]);
    const second = await seedDemoPages(t.db);
    expect(second[0]!.published).toBe(false);
    expect(await shopPageVersionsOf(t.db, shop.shop.id)).toHaveLength(1);
  });

  it("leaves the document of a shop that is not a demo as its owner published it", async () => {
    const [owner] = await t.db.select({ id: accounts.id }).from(accounts).limit(1);
    const [real] = await t.db
      .insert(shops)
      .values({
        ownerId: owner!.id,
        name: "Salon réel",
        legalName: "Salon réel",
        kind: "salon",
        address: "Montréal",
        registrant: false,
        slug: "salon-reel",
      })
      .returning({ id: shops.id });
    const own = structuredClone(shopStarters.baseStudio);
    own.sections = own.sections.filter((section) => section.type !== "team");
    await saveShopPageDraft(t.db, real!.id, own, null);
    await publishShopPageDraft(t.db, real!.id, null);
    // Even at a demo's own address (the walker's, free in this database): only a showcase shop is refreshed.
    for (const slug of ["salon-reel", SAINT_HENRI.shop.slug]) {
      await t.db.update(shops).set({ slug }).where(eq(shops.id, real!.id));
      await seedDemoPages(t.db);
      await refreshWalkerShop(t.db);
      expect((await publishedShopPage(t.db, real!.id)).page).toEqual(own);
      expect(await shopPageVersionsOf(t.db, real!.id)).toHaveLength(1);
    }
  });
});
