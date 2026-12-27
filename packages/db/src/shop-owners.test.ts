import { documentFromLegacy } from "@folioviv/core";
import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { accounts, auditLog, memberships, shopPageVersions, shops, shopWallItems, staff } from "./schema";
import { publicShop, saveShopPage } from "./service-shop";
import { saveWall, wallOf } from "./shop-community";
import { handOverShops, misownedShops, releaseShops } from "./shop-owners";
import {
  draftShopPage,
  lockPages,
  publishedShopPage,
  publishShopPageDraft,
  rollbackShopPage,
  saveShopPageDraft,
} from "./shop-page-versions";
import { freshDatabase } from "./test/db";
import { account, walkerShop } from "./test/fixtures";
import { transactionOn } from "./transaction";

let t: Awaited<ReturnType<typeof freshDatabase>>;
beforeAll(async () => {
  t = await freshDatabase();
});
afterAll(async () => t.drop());

const BY = { actorId: null, actorLabel: "vitest" };
const shopRow = async (id: string) => (await t.db.select().from(shops).where(eq(shops.id, id)))[0]!;
const join = (scopeId: string, accountId: string, role: "owner" | "manager", since: string) =>
  t.db.insert(memberships).values({ scopeId, accountId, role, createdAt: new Date(since) });
const leave = (accountId: string) => t.db.delete(memberships).where(eq(memberships.accountId, accountId));
const handOver = (...ids: string[]) => transactionOn(t.pool, (run) => handOverShops(run, ids, BY));

describe("the account a shop goes by, when it stops being an owner", () => {
  it("moves to the oldest owner whose account the public page accepts, never to a manager", async () => {
    const { owner, shopId } = await walkerShop(t.db, "succession");
    const [manager, suspended, second, third] = await Promise.all(
      ["manager", "suspended", "second", "third"].map((name) => account(t.db, `${name}-succession@example.test`)),
    );
    await t.db.update(accounts).set({ status: "SUSPENDED" }).where(eq(accounts.id, suspended!.id));
    await join(shopId, manager!.id, "manager", "2026-01-01");
    await join(shopId, suspended!.id, "owner", "2026-01-02");
    await join(shopId, third!.id, "owner", "2026-01-04");
    await join(shopId, second!.id, "owner", "2026-01-03");
    expect(await handOver(shopId)).toEqual([]); // its creator is still an owner: nothing moves
    await leave(owner.id);
    expect(await handOver(shopId)).toEqual([{ id: shopId, from: owner.id, to: second!.id }]);
    expect(await publicShop(t.db, "pattes-succession")).toMatchObject({ shop: { id: shopId } });
  });

  it("each of the two accounts keeps exactly one default shop, and the shop joins the new one's collections", async () => {
    const mine = await walkerShop(t.db, "default-a");
    const theirs = await walkerShop(t.db, "default-b");
    const [extra] = await t.db
      .insert(shops)
      .values({
        ownerId: mine.owner.id,
        name: "Second",
        legalName: "Second",
        kind: "services",
        registrant: false,
        address: "1 rue Test",
      })
      .returning();
    await join(mine.shopId, theirs.owner.id, "owner", "2026-01-01");
    await t.db.delete(memberships).where(eq(memberships.scopeId, mine.shopId));
    await join(mine.shopId, theirs.owner.id, "owner", "2026-01-01");
    await handOver(mine.shopId);
    const handed = await shopRow(mine.shopId);
    expect(handed).toMatchObject({ ownerId: theirs.owner.id, isDefault: false });
    expect(handed.collectionId).toBe((await shopRow(theirs.shopId)).collectionId);
    expect((await shopRow(theirs.shopId)).isDefault).toBe(true);
    expect((await shopRow(extra!.id)).isDefault).toBe(true);
  });

  it("releasing an account answers the shops it is the last owner of, and leaves them as they are", async () => {
    const { owner, shopId } = await walkerShop(t.db, "sole");
    expect(await transactionOn(t.pool, (run) => releaseShops(run, owner.id, BY))).toMatchObject([
      { id: shopId, name: "Pattes de Saint-Henri" },
    ]);
    expect((await shopRow(shopId)).ownerId).toBe(owner.id);
  });

  it("releasing the account a shop still goes by answers that shop too, when it has no owner member at all", async () => {
    const { owner, shopId } = await walkerShop(t.db, "memberless");
    await leave(owner.id);
    expect(await transactionOn(t.pool, (run) => releaseShops(run, owner.id, BY))).toEqual([
      { id: shopId, name: "Pattes de Saint-Henri" },
    ]);
    await join(shopId, owner.id, "owner", "2026-01-01"); // the count of the next test starts with no shop in the bad state
  });

  it("finds the shops already in the bad state and repairs those that still have an owner, once", async () => {
    const [left, deleted, nobody] = [
      await walkerShop(t.db, "bad-left"),
      await walkerShop(t.db, "bad-deleted"),
      await walkerShop(t.db, "bad-nobody"),
    ];
    const heir = await account(t.db, "heir-bad@example.test");
    for (const shop of [left, deleted]) await join(shop.shopId, heir.id, "owner", "2026-01-01");
    await leave(left.owner.id);
    await t.db.delete(accounts).where(inArray(accounts.id, [deleted.owner.id, nobody.owner.id]));

    const bad = await transactionOn(t.pool, misownedShops);
    expect(bad).toEqual({
      strayed: [left.shopId, deleted.shopId].sort((a, b) => (a < b ? -1 : 1)),
      ownerless: [nobody.shopId],
    });
    expect(await handOver(...bad.strayed)).toHaveLength(2);
    expect(await publicShop(t.db, "pattes-bad-deleted")).toMatchObject({ shop: { id: deleted.shopId } });
    expect(await handOver(...bad.strayed)).toEqual([]);
    expect(await transactionOn(t.pool, misownedShops)).toEqual({ strayed: [], ownerless: [nobody.shopId] });
    const lines = await t.db.select().from(auditLog).where(inArray(auditLog.targetId, bad.strayed));
    expect(lines.map((line) => line.action)).toEqual(["shop.handed_over", "shop.handed_over"]);
  });
});

describe("what a page says about a person whose account is deleted", () => {
  const release = (accountId: string) => transactionOn(t.pool, (run) => releaseShops(run, accountId, BY));
  /** A shop with its creator and a second owner. */
  const shared = async (tag: string) => {
    const { owner, shopId } = await walkerShop(t.db, tag);
    const partner = await account(t.db, `partner-${tag}@example.test`);
    await join(shopId, partner.id, "owner", "2026-01-02");
    return { creator: owner.id, partner: partner.id, shopId, slug: `pattes-${tag}` };
  };
  /** The page as its settings send it: every field, each time. */
  const save = (accountId: string, shopId: string, slug: string, details: Record<string, string>) =>
    saveShopPage(
      t.db,
      accountId,
      {
        name: "Pattes",
        legalName: "Pattes",
        address: "1 rue Test",
        slug,
        ownerName: "La boutique",
        published: false,
        ...{ bioFr: "", bioEn: "", publicPhone: "", publicEmail: "" },
        ...details,
      },
      { shopId },
    );
  const page = (body: Record<string, string>) => {
    const doc = documentFromLegacy({ sections: [{ id: "trust", visible: true }], trade: "pets" });
    Object.assign(
      doc.sections.find((section) => section.type === "story")!,
      { settings: { body } },
    );
    return doc;
  };
  const storyOf = async (shopId: string) =>
    (await publishedShopPage(t.db, shopId)).page.sections.find((section) => section.type === "story")!.settings;
  const card = (signature: string) => ({
    ...{ kind: "note", x: 1, y: 1, rotation: 0, z: 1, attachment: "pin", textFr: "Merci", textEn: "Thanks" },
    signature,
  });
  const signatures = async (shopId: string) =>
    (await wallOf(t.db, shopId)).items.map((item) => (item.kind === "note" ? item.signature : null)).sort();

  it("each text goes with the account that last changed it: sending a page again changes no writer", async () => {
    const { creator, partner, shopId, slug } = await shared("writers");
    const texts = {
      ownerName: "Mathilde R.",
      bioFr: "Mathilde",
      publicPhone: "514 555 0142",
      publicEmail: "m@example.com",
    };
    await save(creator, shopId, slug, texts);
    await save(partner, shopId, slug, { ...texts, publicEmail: "bonjour@example.com" });
    expect((await shopRow(shopId)).ownerDetailsBy).toEqual({
      name: creator,
      bioFr: creator,
      publicPhone: creator,
      publicEmail: partner,
    });
    await release(partner);
    expect(await shopRow(shopId)).toMatchObject({ bioFr: "Mathilde", publicPhone: "514 555 0142", publicEmail: null });
    expect((await shopRow(shopId)).ownerDetailsRemovedAt, "the page still has a phone").toBeNull();
  });

  it("a biography goes in both languages when one of them is the person's", async () => {
    const { creator, partner, shopId, slug } = await shared("bilingual");
    await save(creator, shopId, slug, { publicPhone: "514 555 0111" });
    await save(partner, shopId, slug, { publicPhone: "514 555 0111", bioFr: "Béa colore" });
    await save(creator, shopId, slug, { publicPhone: "514 555 0111", bioFr: "Béa colore", bioEn: "Béa colours" });
    await release(partner);
    expect(await shopRow(shopId)).toMatchObject({ bioFr: null, bioEn: null, publicPhone: "514 555 0111" });
  });

  it("a page left with no phone and no e-mail asks its owner for theirs", async () => {
    const { partner, shopId, slug } = await shared("asked");
    await save(partner, shopId, slug, { publicPhone: "514 555 0142" });
    await release(partner);
    expect((await shopRow(shopId)).ownerDetailsRemovedAt).toBeInstanceOf(Date);
  });

  it("the Story text follows whoever wrote it, not who saved, published or restored the version", async () => {
    const { creator, partner, shopId } = await shared("story");
    await saveShopPageDraft(t.db, shopId, page({ fr: "Béa colore" }), partner);
    await publishShopPageDraft(t.db, shopId, creator);
    await saveShopPageDraft(t.db, shopId, page({ fr: "Béa colore", en: "Béa colours" }), creator);
    const { version } = await publishShopPageDraft(t.db, shopId, creator);
    await saveShopPageDraft(t.db, shopId, page({ fr: "Le salon", en: "The salon" }), creator);
    await publishShopPageDraft(t.db, shopId, creator);
    await rollbackShopPage(t.db, shopId, version, creator);
    await saveShopPageDraft(t.db, shopId, page({ fr: "Le salon", en: "The salon" }), creator);
    await release(partner);
    expect(await storyOf(shopId)).toEqual({ body: {} });
    const kept = await t.db.select().from(shopPageVersions).where(eq(shopPageVersions.shopId, shopId));
    expect(kept).toHaveLength(5);
    expect(JSON.stringify(kept)).not.toContain("Béa");
    expect(JSON.stringify((await draftShopPage(t.db, shopId)).page), "the creator's own words stay").toContain(
      "The salon",
    );
  });

  /** The page then goes by the second owner, who gives it their own name and biography. */
  const takenOver = async ({ creator, partner, shopId, slug }: Awaited<ReturnType<typeof shared>>) => {
    await leave(creator);
    await handOver(shopId);
    await save(partner, shopId, slug, { ownerName: "Béa", bioFr: "Béa colore", publicPhone: "514 555 0111" });
  };

  it.each([
    ["the creator", {}],
    ["the partner who typed and undid", { fr: "Mathilde coupe" }],
  ])("a letter typed in the Story and undone changes no writer: %s leaves", async (who, left) => {
    const shop = await shared(who === "the creator" ? "undo-a" : "undo-b");
    const { creator, partner, shopId } = shop;
    const story = { fr: "Mathilde coupe" };
    await saveShopPageDraft(t.db, shopId, page(story), creator);
    await publishShopPageDraft(t.db, shopId, creator);
    // The composer saves by itself: each state on the way is a draft.
    await saveShopPageDraft(t.db, shopId, page({ fr: "Mathilde coupes" }), partner);
    await saveShopPageDraft(t.db, shopId, page(story), partner);
    await publishShopPageDraft(t.db, shopId, partner);
    if (who === "the creator") {
      await takenOver(shop);
    }
    await release(who === "the creator" ? creator : partner);
    expect(await storyOf(shopId)).toEqual({ body: left });
  });

  it("a signature with no writer on record is the account's the shop leaves, also once the page speaks of someone else", async () => {
    const shop = await shared("unsigned");
    await saveWall(t.db, shop.shopId, { texture: "brick", items: [card("Mathilde")] }, 12);
    await takenOver(shop);
    await saveWall(t.db, shop.shopId, { texture: "brick", items: [card("Mathilde"), card("Béa")] }, 12, shop.partner);
    await release(shop.creator);
    expect(await signatures(shop.shopId)).toEqual(["", "Béa"]);
  });

  it.each([
    ["a Story text", { fr: "Mathilde" }, "", true],
    ["a signature", {}, "Mathilde", true],
    ["neither", {}, "", false],
  ])("the new owner is told that texts are gone when %s was taken off", async (what, body, signature, told) => {
    const { creator, partner, shopId, slug } = await shared(`told-${what.split(" ").at(-1)!.toLowerCase()}`);
    await saveShopPageDraft(t.db, shopId, page(body), creator);
    await publishShopPageDraft(t.db, shopId, creator);
    await saveWall(t.db, shopId, { texture: "brick", items: [card(signature)] }, 12, creator);
    await release(creator);
    expect(await shopRow(shopId)).toMatchObject({ ownerDetailsRemovedAt: expect.any(Date), ownerTextsRemoved: told });
    await save(partner, shopId, slug, { publicPhone: "514 555 0111" });
    expect(await shopRow(shopId)).toMatchObject({ ownerDetailsRemovedAt: null, ownerTextsRemoved: false });
  });

  it("the texts written before the page recorded their writers go with the author of the version, or with the page's name", async () => {
    const { creator, partner, shopId, slug } = await shared("before");
    await saveShopPageDraft(t.db, shopId, page({ fr: "Béa colore" }), partner);
    await publishShopPageDraft(t.db, shopId, partner);
    await saveWall(t.db, shopId, { texture: "brick", items: [card("Béa")] }, 12);
    await t.db.update(shopPageVersions).set({ storyBy: {} }).where(eq(shopPageVersions.shopId, shopId));
    await release(partner);
    expect(await storyOf(shopId)).toEqual({ body: {} });
    expect(await signatures(shopId), "the page's name and biography were never theirs").toEqual(["Béa"]);

    const heir = await account(t.db, "heir-before@example.test");
    await join(shopId, heir.id, "owner", "2026-01-03");
    await save(heir.id, shopId, slug, { ownerName: "Ève" });
    await release(heir.id);
    expect(await signatures(shopId)).toEqual([""]);
    expect((await shopRow(shopId)).ownerId).toBe(creator);
  });

  it("a signature goes with whoever signed the card, also after another owner saved the wall", async () => {
    const { creator, partner, shopId } = await shared("signed");
    const wall = (...items: unknown[]) => ({ texture: "brick", items });
    await saveWall(t.db, shopId, wall(card("Béa")), 12, partner);
    await saveWall(t.db, shopId, wall(card("Béa"), card("Mathilde")), 12, creator);
    await release(partner);
    expect(await signatures(shopId)).toEqual(["", "Mathilde"]);
    const signed = await t.db.select().from(shopWallItems).where(eq(shopWallItems.shopId, shopId));
    expect(signed.map((item) => item.signedBy).sort()).toEqual([creator, null]);
  });

  it("the last owner's own words go too: the shop could be given to someone else later", async () => {
    const { owner, shopId } = await walkerShop(t.db, "alone");
    await save(owner.id, shopId, "pattes-alone", {
      ownerName: "Mathilde",
      bioFr: "Mathilde",
      publicPhone: "514 555 0142",
    });
    await t.db.update(shops).set({ ownerDetailsBy: {} }).where(eq(shops.id, shopId)); // saved before the writers were recorded
    await release(owner.id);
    expect(await shopRow(shopId)).toMatchObject({ bioFr: null, publicPhone: null, name: "Pattes" });
    const [person] = await t.db.select().from(staff).where(eq(staff.shopId, shopId));
    expect(person!.name).toBe("Pattes");
  });

  it("an owner's own line of the team loses their name; an employee's stays, the shop's calendar goes by it", async () => {
    const { partner, shopId } = await shared("team");
    const employee = await account(t.db, "employee-team@example.test");
    await t.db
      .insert(memberships)
      .values({ scopeId: shopId, accountId: employee.id, role: "staff", createdAt: new Date() });
    await t.db.insert(staff).values([
      { shopId, name: "Béa", accountId: partner },
      { shopId, name: "Karim", accountId: employee.id },
    ]);
    await release(partner);
    await release(employee.id);
    const names = (await t.db.select().from(staff).where(eq(staff.shopId, shopId))).map((person) => person.name);
    expect(names).not.toContain("Béa");
    expect(names).toContain("Karim");
  });

  it("waits for a save of the page in progress, and takes off what it wrote", async () => {
    const { creator, shopId } = await shared("race");
    await saveShopPageDraft(t.db, shopId, page({}), creator);
    const { deletion } = await transactionOn(t.pool, async (run) => {
      await lockPages(run, [shopId]);
      const waiting = { deletion: release(creator) };
      const waits = "SELECT 1 FROM pg_locks WHERE locktype = 'advisory' AND NOT granted";
      await vi.waitFor(async () => expect((await t.pool.query(waits)).rows).toHaveLength(1), { timeout: 5000 });
      await run("UPDATE shop_page_versions SET doc = $2 WHERE shop_id = $1", [
        shopId,
        JSON.stringify(page({ fr: "Mathilde" })),
      ]);
      return waiting;
    });
    await deletion;
    expect(JSON.stringify((await draftShopPage(t.db, shopId)).page)).not.toContain("Mathilde");
  });
});
