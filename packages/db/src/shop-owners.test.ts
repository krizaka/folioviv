import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { accounts, auditLog, memberships, shops } from "./schema";
import { publicShop } from "./service-shop";
import { handOverShops, misownedShops, releaseShops } from "./shop-owners";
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
