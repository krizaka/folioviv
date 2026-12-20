import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { exploreShops } from "./explore";
import { accounts, auditLog, shopDomains, shops } from "./schema";
import { bookVisit, currentSlugOf, joinShop, publicShop, restoreShop, saveShopPage, suspendShop } from "./service-shop";
import { activeDomainOfSlug, shopOfCustomHost } from "./shop-domains";
import { freshDatabase } from "./test/db";
import { account } from "./test/fixtures";

let t: Awaited<ReturnType<typeof freshDatabase>>;
beforeAll(async () => {
  t = await freshDatabase();
});
afterAll(async () => t.drop());

const NOW = new Date("2026-10-19T12:00:00Z");
const ACTOR = { actorId: null, actorLabel: "admin (test)", now: NOW };

/** A published shop on a custom domain, its owner verified and active (the fixture's default). */
async function liveShop(tag: string) {
  const owner = await account(t.db, `gate-${tag}@example.test`);
  const slug = `salon-gate-${tag}`;
  const { shopId } = await saveShopPage(
    t.db,
    owner.id,
    { name: "Salon", legalName: "Salon", address: "1 rue Test", slug, ownerName: "Éric" },
    {},
    { terms: [] },
  );
  await t.db.update(shops).set({ published: true, customDomainEnabled: true }).where(eq(shops.id, shopId));
  const hostname = `book.gate-${tag}.test`;
  await t.db.insert(shopDomains).values({ shopId, hostname, state: "active", token: "t" });
  return { owner, shopId, slug, hostname };
}

async function expectPublic(s: { slug: string; hostname: string }, expected: boolean) {
  expect(await publicShop(t.db, s.slug)).toEqual(expected ? expect.anything() : null);
  expect(await shopOfCustomHost(t.db, s.hostname)).toEqual(expected ? { slug: s.slug } : null);
  expect(await activeDomainOfSlug(t.db, s.slug)).toBe(expected ? s.hostname : null);
  const listed = (await exploreShops(t.db, NOW)).map((x) => x.slug);
  if (!expected) expect(listed).not.toContain(s.slug);
}

describe("the publication gate (ADR-005 slice 4, A): published, not held, not suspended, owner verified and active", () => {
  it("serves a published shop of a verified, active owner on the slug host and the custom domain", async () => {
    await expectPublic(await liveShop("ok"), true);
  });

  it("serves nothing for a suspended shop, and again once restored; both are audited", async () => {
    const s = await liveShop("susp");
    await suspendShop(t.db, s.shopId, { ...ACTOR, reason: "phishing report #1" });
    expect(
      await t.db
        .select({ at: shops.suspendedAt, why: shops.suspendedReason })
        .from(shops)
        .where(eq(shops.id, s.shopId)),
    ).toEqual([{ at: NOW, why: "phishing report #1" }]);
    await expectPublic(s, false);
    await restoreShop(t.db, s.shopId, ACTOR);
    await expectPublic(s, true);
    const trail = await t.db.select({ action: auditLog.action, target: auditLog.targetId }).from(auditLog);
    expect(trail).toEqual(
      expect.arrayContaining([
        { action: "shop.suspend", target: s.shopId },
        { action: "shop.restore", target: s.shopId },
      ]),
    );
  });

  it("serves nothing while the owner's e-mail is unverified", async () => {
    const s = await liveShop("unver");
    await t.db.update(accounts).set({ emailVerifiedAt: null }).where(eq(accounts.id, s.owner.id));
    await expectPublic(s, false);
    await t.db.update(accounts).set({ emailVerifiedAt: NOW }).where(eq(accounts.id, s.owner.id));
    await expectPublic(s, true);
  });

  it("serves nothing while the owner's account is suspended, and not for a shop with no owner", async () => {
    const s = await liveShop("acct");
    await t.db.update(accounts).set({ status: "SUSPENDED" }).where(eq(accounts.id, s.owner.id));
    await expectPublic(s, false);
    await t.db.update(accounts).set({ status: "ACTIVE" }).where(eq(accounts.id, s.owner.id));
    await t.db.update(shops).set({ ownerId: null }).where(eq(shops.id, s.shopId));
    await expectPublic(s, false);
  });

  it("closes a former address, joining and booking for a shop that is not public", async () => {
    const s = await liveShop("former");
    await saveShopPage(
      t.db,
      s.owner.id,
      { name: "Salon", legalName: "Salon", address: "1 rue Test", slug: "salon-gate-former-2", ownerName: "Éric" },
      {},
      { terms: [] },
    );
    // A save without `published` unpublishes the shop: publish it again the way `liveShop` does.
    await t.db.update(shops).set({ published: true }).where(eq(shops.id, s.shopId));
    expect(await currentSlugOf(t.db, s.slug)).toBe("salon-gate-former-2");
    const guest = await account(t.db, "gate-guest@example.test");
    const input = {
      fullName: "Camille Test",
      phone: "514-555-0100",
      consentService: true as const,
      language: "fr" as const,
      consentReminders: false,
    };
    const { clientId } = await joinShop(t.db, guest.id, guest.email, s.shopId, input);
    await suspendShop(t.db, s.shopId, { ...ACTOR, reason: "takedown" });
    expect(await currentSlugOf(t.db, s.slug)).toBeNull();
    await expect(joinShop(t.db, guest.id, guest.email, s.shopId, input)).rejects.toMatchObject({
      code: "AK_SHOP_UNKNOWN",
    });
    await expect(
      bookVisit(t.db, { clientId, serviceId: s.shopId, zoneId: null, dependantIds: [], startsAt: NOW, now: NOW }),
    ).rejects.toMatchObject({ code: "AK_SHOP_UNKNOWN" });
  });

  it("refreshes the search table: a suspended shop leaves it and comes back on restore", async () => {
    const s = await liveShop("search");
    const inSearch = async () =>
      (await t.pool.query("SELECT 1 FROM shop_search WHERE shop_id = $1", [s.shopId])).rowCount;
    expect(await inSearch()).toBe(1);
    await suspendShop(t.db, s.shopId, { ...ACTOR, reason: "x" });
    expect(await inSearch()).toBe(0);
    await restoreShop(t.db, s.shopId, ACTOR);
    expect(await inSearch()).toBe(1);
    await t.db.update(accounts).set({ status: "SUSPENDED" }).where(eq(accounts.id, s.owner.id));
    expect(await inSearch()).toBe(0);
  });
});
