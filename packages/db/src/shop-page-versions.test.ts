import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { documentFromLegacy, LEGACY_SECTION_IDS, MIGRATION_0038_BOOKING_SECTIONS, shopTypeOf } from "@folioviv/core";
import { parseShopPage } from "@krizaka/ui/shop";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { migrate } from "./migrate";
import { SHOP_PAGE_DOCUMENT_MIGRATION_SQL } from "./shop-page-document-migration";
import {
  discardShopPageDraft,
  draftShopPage,
  publishedShopPage,
  publishShopPageDraft,
  readShopPage,
  rollbackShopPage,
  SHOP_PAGE_ARCHIVE_KEEP,
  saveShopPageDraft,
  setShopAccent,
  ShopPageInvalidError,
  shopAccentOf,
  shopPageVersionsOf,
} from "./shop-page-versions";
import { freshDatabase, freshEmptyDatabase } from "./test/db";
import { walkerShop } from "./test/fixtures";

let t: Awaited<ReturnType<typeof freshDatabase>>;
beforeAll(async () => {
  t = await freshDatabase();
});
afterAll(async () => t.drop());

const full = (hide: string[] = []) => LEGACY_SECTION_IDS.map((id) => ({ id, visible: !hide.includes(id) }));

describe("the shop page document", () => {
  it("reads a shop that never saved a page as its trade's starter, and writes nothing", async () => {
    const shop = await walkerShop(t.db, "doc-starter");
    const { page, version } = await publishedShopPage(t.db, shop.shopId);
    expect(version).toBeNull();
    expect(page.preset.id).toMatch(/^pets-/);
    expect(await shopPageVersionsOf(t.db, shop.shopId)).toEqual([]);
  });

  it("keeps one draft per shop, publishes it, archives the previous page and rolls back as a new version", async () => {
    const shop = await walkerShop(t.db, "doc-flow");
    const a = documentFromLegacy({ sections: full(), trade: "pets" });
    const b = documentFromLegacy({ sections: full(["wall"]), trade: "pets" });
    await saveShopPageDraft(t.db, shop.shopId, a, shop.owner.id);
    await saveShopPageDraft(t.db, shop.shopId, a, shop.owner.id);
    expect((await shopPageVersionsOf(t.db, shop.shopId)).map((v) => v.status)).toEqual(["draft"]);
    expect(await publishShopPageDraft(t.db, shop.shopId, shop.owner.id)).toEqual({ version: 2 });
    await saveShopPageDraft(t.db, shop.shopId, b, shop.owner.id);
    expect((await draftShopPage(t.db, shop.shopId)).draft).toBe(true);
    expect((await publishedShopPage(t.db, shop.shopId)).version).toBe(2);
    expect(await publishShopPageDraft(t.db, shop.shopId, shop.owner.id)).toEqual({ version: 4 });
    expect((await shopPageVersionsOf(t.db, shop.shopId)).map((v) => [v.version, v.status])).toEqual([
      [4, "published"],
      [2, "archived"],
    ]);
    expect(await rollbackShopPage(t.db, shop.shopId, 2, shop.owner.id)).toEqual({ version: 5, draftReset: false });
    expect((await publishedShopPage(t.db, shop.shopId)).page.sections.some((s) => s.disabled)).toBe(false);
    await expect(publishShopPageDraft(t.db, shop.shopId, null)).rejects.toMatchObject({
      code: "AK_SHOP_PAGE_NO_DRAFT",
    });
  });

  it("refuses an invalid document with the path of each issue, and writes nothing", async () => {
    const shop = await walkerShop(t.db, "doc-invalid");
    const bad = {
      ...documentFromLegacy({ sections: full(), trade: "pets" }),
      sections: [{ key: "s_x", type: "services", variant: "nope", settings: {} }],
    };
    const err = await saveShopPageDraft(t.db, shop.shopId, bad, null).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ShopPageInvalidError);
    expect((err as ShopPageInvalidError).issues[0]?.path).toMatch(/^sections\.0/);
    expect(await shopPageVersionsOf(t.db, shop.shopId)).toEqual([]);
    expect(() => readShopPage({ schema: 99 })).toThrow(ShopPageInvalidError);
  });

  it("bounds the document at 16 sections", async () => {
    const shop = await walkerShop(t.db, "doc-bounds");
    const doc = documentFromLegacy({ sections: full(), trade: "pets" });
    const over = {
      ...doc,
      sections: [...doc.sections, ...doc.sections.slice(1, 3).map((s, i) => ({ ...s, key: `s_extra_${i}` }))],
    };
    await expect(saveShopPageDraft(t.db, shop.shopId, over, null)).rejects.toBeInstanceOf(ShopPageInvalidError);
  });

  it("keeps the last archived versions only", async () => {
    const shop = await walkerShop(t.db, "doc-archive");
    const doc = documentFromLegacy({ sections: full(), trade: "pets" });
    for (let i = 0; i < SHOP_PAGE_ARCHIVE_KEEP + 3; i++) {
      await saveShopPageDraft(t.db, shop.shopId, doc, null);
      await publishShopPageDraft(t.db, shop.shopId, null);
    }
    const versions = await shopPageVersionsOf(t.db, shop.shopId);
    expect(versions.filter((v) => v.status === "archived")).toHaveLength(SHOP_PAGE_ARCHIVE_KEEP);
    expect(versions.filter((v) => v.status === "published")).toHaveLength(1);
  });

  it("never reaches another shop's versions (not found)", async () => {
    const mine = await walkerShop(t.db, "doc-own");
    const other = await walkerShop(t.db, "doc-other");
    const doc = documentFromLegacy({ sections: full(), trade: "pets" });
    await saveShopPageDraft(t.db, other.shopId, doc, null);
    await publishShopPageDraft(t.db, other.shopId, null);
    await saveShopPageDraft(t.db, other.shopId, doc, null);
    await publishShopPageDraft(t.db, other.shopId, null);
    await expect(rollbackShopPage(t.db, mine.shopId, 1, null)).rejects.toMatchObject({ code: "AK_NOT_FOUND" });
    expect(await shopPageVersionsOf(t.db, mine.shopId)).toEqual([]);
  });
});

describe("rollback and discard against the draft (folioviv#427)", () => {
  const edited = (n: number) => ({
    ...documentFromLegacy({ sections: full(), trade: "pets" }),
    sections: documentFromLegacy({ sections: full(), trade: "pets" }).sections.slice(0, n),
  });
  async function twoVersions(label: string) {
    const shop = await walkerShop(t.db, label);
    await saveShopPageDraft(t.db, shop.shopId, edited(3), null);
    await publishShopPageDraft(t.db, shop.shopId, null);
    await saveShopPageDraft(t.db, shop.shopId, edited(4), null);
    await publishShopPageDraft(t.db, shop.shopId, null);
    return shop;
  }

  it("resets the draft with the rollback by default, so the composer shows the restored page", async () => {
    const shop = await twoVersions("doc-rb-reset");
    await saveShopPageDraft(t.db, shop.shopId, edited(2), null);
    const back = await rollbackShopPage(t.db, shop.shopId, 2, null);
    expect(back.draftReset).toBe(true);
    const draft = await draftShopPage(t.db, shop.shopId);
    expect(draft.draft).toBe(false);
    expect(draft.page).toEqual((await publishedShopPage(t.db, shop.shopId)).page);
  });

  it("keeps the draft when asked", async () => {
    const shop = await twoVersions("doc-rb-keep");
    await saveShopPageDraft(t.db, shop.shopId, edited(2), null);
    expect((await rollbackShopPage(t.db, shop.shopId, 2, null, { keepDraft: true })).draftReset).toBe(false);
    const draft = await draftShopPage(t.db, shop.shopId);
    expect(draft.draft).toBe(true);
    expect(draft.page.sections).toHaveLength(2);
  });

  it("discards the draft: it then equals the published page; nothing to discard is not an error", async () => {
    const shop = await twoVersions("doc-discard");
    await saveShopPageDraft(t.db, shop.shopId, edited(2), null);
    expect(await discardShopPageDraft(t.db, shop.shopId)).toEqual({ discarded: true });
    expect((await draftShopPage(t.db, shop.shopId)).page).toEqual((await publishedShopPage(t.db, shop.shopId)).page);
    expect(await discardShopPageDraft(t.db, shop.shopId)).toEqual({ discarded: false });
  });
});

describe("the accent within the look (folioviv#402)", () => {
  it("is null until chosen, stored without a page row, and cleared with null", async () => {
    const shop = await walkerShop(t.db, "doc-accent");
    expect(await shopAccentOf(t.db, shop.shopId)).toBeNull();
    await setShopAccent(t.db, shop.shopId, "folioviv:accent-2");
    expect(await shopAccentOf(t.db, shop.shopId)).toBe("folioviv:accent-2");
    await setShopAccent(t.db, shop.shopId, null);
    expect(await shopAccentOf(t.db, shop.shopId)).toBeNull();
  });
  it("refuses a value that is not an accent name", async () => {
    const shop = await walkerShop(t.db, "doc-accent-bad");
    await expect(setShopAccent(t.db, shop.shopId, "red; drop")).rejects.toThrow();
  });
});

describe("the page is parsed at read time (folioviv#401)", () => {
  it("does not draw half of a stored document that no longer parses: it serves the starter and names the path", async () => {
    const shop = await walkerShop(t.db, "doc-read");
    const doc = documentFromLegacy({ sections: full(), trade: "pets" });
    await t.pool.query(
      `INSERT INTO shop_page_versions (shop_id, version, status, schema, doc, published_at) VALUES ($1, 1, 'published', 1, $2::jsonb, now())`,
      [shop.shopId, JSON.stringify({ ...doc, sections: [{ ...doc.sections[0], variant: "nope" }] })],
    );
    const read = await publishedShopPage(t.db, shop.shopId);
    expect(read.fallback).toBe("starter");
    expect(read.unreadable).toEqual([{ version: 1, paths: ["sections.0.variant"] }]);
  });

  it("brings a document through migrateShopPage before parsing it", async () => {
    const doc = documentFromLegacy({ sections: full(), trade: "pets" });
    expect(readShopPage(JSON.parse(JSON.stringify(doc))).schema).toBe(1);
  });
});

describe("a public page stays up when its stored document cannot be read (krizaka-internal#8276)", () => {
  const doc = (n: number) => ({
    ...documentFromLegacy({ sections: full(), trade: "pets" }),
    sections: documentFromLegacy({ sections: full(), trade: "pets" }).sections.slice(0, n),
  });
  async function threeVersions(label: string) {
    const shop = await walkerShop(t.db, label);
    for (const n of [3, 4, 5]) {
      await saveShopPageDraft(t.db, shop.shopId, doc(n), null);
      await publishShopPageDraft(t.db, shop.shopId, null);
    }
    return shop; // a publish takes a fresh number: 2 and 4 archived, 6 published
  }
  const corrupt = (shopId: string, version: number) =>
    t.db.execute(
      sql`UPDATE shop_page_versions SET doc = '{"schema":1,"sections":"broken"}'::jsonb WHERE shop_id = ${shopId} AND version = ${version}`,
    );

  it("an unreadable page falls back to the last readable version", async () => {
    const shop = await threeVersions("fb-archived");
    await corrupt(shop.shopId, 6);
    const read = await publishedShopPage(t.db, shop.shopId);
    expect(read.fallback).toBe("archived");
    expect(read.version).toBe(4);
    expect(read.page.sections).toHaveLength(4);
    expect(read.unreadable.map((u) => u.version)).toEqual([6]);
  });

  it("with nothing readable the starter is drawn", async () => {
    const shop = await threeVersions("fb-starter");
    for (const v of [2, 4, 6]) await corrupt(shop.shopId, v);
    const read = await publishedShopPage(t.db, shop.shopId);
    expect(read.fallback).toBe("starter");
    expect(read.version).toBeNull();
    expect(read.page.preset.id).toMatch(/^pets-/);
    expect(read.unreadable.map((u) => u.version)).toEqual([6, 4, 2]);
  });

  it("a fallback writes nothing", async () => {
    const shop = await threeVersions("fb-nowrite");
    await corrupt(shop.shopId, 6);
    const before = await t.db.execute(
      sql`SELECT * FROM shop_page_versions WHERE shop_id = ${shop.shopId} ORDER BY version`,
    );
    await publishedShopPage(t.db, shop.shopId);
    const after = await t.db.execute(
      sql`SELECT * FROM shop_page_versions WHERE shop_id = ${shop.shopId} ORDER BY version`,
    );
    expect(after.rows).toEqual(before.rows);
  });

  it("the draft still throws for the owner's screen", async () => {
    const shop = await threeVersions("fb-draft");
    await saveShopPageDraft(t.db, shop.shopId, doc(3), null);
    await t.db.execute(
      sql`UPDATE shop_page_versions SET doc = '{"schema":1,"sections":"broken"}'::jsonb WHERE shop_id = ${shop.shopId} AND status = 'draft'`,
    );
    await expect(draftShopPage(t.db, shop.shopId)).rejects.toBeInstanceOf(ShopPageInvalidError);
  });

  it("with no draft and an unreadable published page the owner's screen throws", async () => {
    const shop = await threeVersions("fb-owner");
    await corrupt(shop.shopId, 6);
    await expect(draftShopPage(t.db, shop.shopId)).rejects.toBeInstanceOf(ShopPageInvalidError);
  });

  it("an unreadable page that is not an object still falls back", async () => {
    const shop = await threeVersions("fb-null");
    await t.db.execute(
      sql`UPDATE shop_page_versions SET doc = 'null'::jsonb WHERE shop_id = ${shop.shopId} AND version = 6`,
    );
    const read = await publishedShopPage(t.db, shop.shopId);
    expect(read.fallback).toBe("archived");
  });
});
