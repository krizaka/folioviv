import { randomBytes } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { isBorrowedMedia, isDemoMedia } from "./demo-media-rule";
import { seedDemoPages } from "./demo-shop-page";
import { ALL_DEMO_SHOPS, seedDemoShops } from "./demo-shops";
import { accounts } from "./schema";
import { SAINT_HENRI_EMAILS, seedSaintHenri } from "./seed-walker";
import { freshDatabase } from "./test/db";

const NOW = new Date("2026-10-21T15:00:00Z");
const SITES = "https://krizaka-assets.b-cdn.net/sites";

/** Every picture and video address a shop's page can draw, with the shop's address. A link to another platform's video is not one of our files. */
const MEDIA_ADDRESSES = `
  SELECT s.slug, m.url FROM shops s JOIN (
    SELECT shop_id, unnest(ARRAY[url, webm_url, mp4_url]) AS url FROM shop_media
    UNION ALL SELECT shop_id, image_url FROM shop_wall_items
    UNION ALL SELECT shop_id, unnest(ARRAY[mp4_url, webm_url, poster_url]) FROM shop_reels
    UNION ALL SELECT shop_id, photo_url FROM shop_announcements
  ) m ON m.shop_id = s.id WHERE m.url IS NOT NULL ORDER BY 1, 2`;

const refusals = (media: readonly { slug: string; url: string }[]) =>
  media.filter((m) => !isDemoMedia(m.url)).map((m) => `${m.slug} shows ${m.url}`);

let t: Awaited<ReturnType<typeof freshDatabase>>;
beforeAll(async () => {
  t = await freshDatabase();
  await t.db.insert(accounts).values(SAINT_HENRI_EMAILS.map((email) => ({ email, passwordHash: "x" })));
  await seedDemoShops(t.db, ALL_DEMO_SHOPS);
  await seedDemoPages(t.db);
  await seedSaintHenri(t.db, randomBytes(32), NOW); // last, as in CI and on a new database: what this seed writes is what the page shows
});
afterAll(async () => t.drop());

describe("what a demo shop's page may show (krizaka-internal#8242)", () => {
  it("is only the demo folder of Folioviv, on every seeded shop", async () => {
    const { rows } = await t.pool.query<{ slug: string; url: string }>(MEDIA_ADDRESSES);
    expect(new Set(rows.map((r) => r.slug))).toEqual(new Set(["cedre-ciseaux", "pattes-saint-henri"]));
    expect(refusals(rows)).toEqual([]);
  });

  it("is never a capture of our app nor another product's picture: the address is refused and the shop named", () => {
    const tour = `${SITES}/folioviv/tour/phone-report.af3aa7b92b.jpg`;
    const other = `${SITES}/sovkora/gallery/mtl-ruelle.021f8cb018.webp`;
    const own = `${SITES}/folioviv/demo/pets-ball.61b264c8bf.webp`;
    expect(refusals([tour, other, own].map((url) => ({ slug: "a-shop", url })))).toEqual([
      `a-shop shows ${tour}`,
      `a-shop shows ${other}`,
    ]);
  });

  it("tells a borrowed picture from an owner's own upload, which no seed may remove", () => {
    expect(isBorrowedMedia(`${SITES}/folioviv/tour/report.b1f25d285f.mp4`)).toBe(true);
    expect(isBorrowedMedia(`${SITES}/verikora/home/hero.0123456789.webp`)).toBe(true);
    expect(isBorrowedMedia(`${SITES}/folioviv/demo/pets-ball.61b264c8bf.webp`)).toBe(false);
    expect(isBorrowedMedia("https://krizaka-assets.b-cdn.net/user/folioviv/shops/1/ab.webp")).toBe(false);
  });
});
