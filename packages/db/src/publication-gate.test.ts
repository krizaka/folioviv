import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { DEMO_SHOPS, seedDemoShops } from "./demo-shops";
import { exploreShops } from "./explore";
import { migrate } from "./migrate";
import { accounts, auditLog, shopDomains, shops } from "./schema";
import { bookVisit, currentSlugOf, joinShop, publicShop, restoreShop, saveShopPage, suspendShop } from "./service-shop";
import { activeDomainOfSlug, shopOfCustomHost } from "./shop-domains";
import { freshDatabase, freshEmptyDatabase } from "./test/db";
import { account } from "./test/fixtures";

let t: Awaited<ReturnType<typeof freshDatabase>>;
beforeAll(async () => {
  t = await freshDatabase();
});
afterAll(async () => t.drop());

const NOW = new Date("2026-10-19T12:00:00Z");
const ACTOR = { actorId: null, actorLabel: "admin (test)", now: NOW };

/** A published showcase shop (Explorer lists only those) on a custom domain, its owner verified and active (the fixture's default). */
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
  await t.db
    .update(shops)
    .set({ published: true, customDomainEnabled: true, showcase: true })
    .where(eq(shops.id, shopId));
  const hostname = `book.gate-${tag}.test`;
  await t.db.insert(shopDomains).values({ shopId, hostname, state: "active", token: "t" });
  return { owner, shopId, slug, hostname };
}

async function expectPublic(s: { slug: string; hostname: string }, expected: boolean) {
  expect(await publicShop(t.db, s.slug)).toEqual(expected ? expect.anything() : null);
  expect(await shopOfCustomHost(t.db, s.hostname)).toEqual(expected ? { slug: s.slug } : null);
  expect(await activeDomainOfSlug(t.db, s.slug)).toBe(expected ? s.hostname : null);
  const listed = (await exploreShops(t.db, NOW)).map((x) => x.slug);
  expect(listed.includes(s.slug)).toBe(expected);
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
    await t.db.update(accounts).set({ status: "ACTIVE" }).where(eq(accounts.id, s.owner.id));
    expect(await inSearch()).toBe(1);
    await t.db.update(accounts).set({ emailVerifiedAt: null }).where(eq(accounts.id, s.owner.id));
    expect(await inSearch()).toBe(0);
  });

  it("keeps the demo shops public when their owners' accounts were made before the gate, unverified", async () => {
    await t.db.insert(accounts).values(DEMO_SHOPS.map((demo) => ({ email: demo.ownerEmail })));
    await seedDemoShops(t.db);
    for (const demo of DEMO_SHOPS) expect(await publicShop(t.db, demo.shop.slug), demo.shop.slug).not.toBeNull();
  });
});

describe("migration 0002 on a database that already holds shops", () => {
  const MIGRATIONS = fileURLToPath(new URL("../drizzle", import.meta.url));
  let old: Awaited<ReturnType<typeof freshEmptyDatabase>>;
  let before: string;
  beforeAll(async () => {
    old = await freshEmptyDatabase();
    before = mkdtempSync(join(tmpdir(), "folioviv-before-0002-"));
    cpSync(MIGRATIONS, before, { recursive: true });
    const journalFile = join(before, "meta", "_journal.json");
    const journal = JSON.parse(readFileSync(journalFile, "utf8")) as { entries: { idx: number }[] };
    writeFileSync(journalFile, JSON.stringify({ ...journal, entries: journal.entries.filter((e) => e.idx < 2) }));
  });
  afterAll(async () => {
    rmSync(before, { recursive: true, force: true });
    await old.drop();
  });

  it("takes out of the search the shops the new gate closes, keeps the others, and changes no shop", async () => {
    await migrate(old.pool, before);
    await old.pool.query(
      `INSERT INTO accounts (email, email_verified_at) VALUES ('verified@example.test', now()), ('unverified@example.test', NULL)`,
    );
    await old.pool.query(
      `INSERT INTO shops (kind, name, slug, legal_name, address, registrant, published, owner_id)
       SELECT 'salon', 'Salon', 'salon-' || split_part(email, '@', 1), 'Salon', '1 rue Test', false, true, id FROM accounts`,
    );
    const listed = async () =>
      (await old.pool.query<{ slug: string }>("SELECT slug FROM shop_search ORDER BY slug")).rows.map((r) => r.slug);
    expect(await listed()).toEqual(["salon-unverified", "salon-verified"]);
    await migrate(old.pool, MIGRATIONS);
    expect(await listed()).toEqual(["salon-verified"]);
    const shopsAfter = await old.pool.query("SELECT published, suspended_at FROM shops");
    expect(shopsAfter.rows).toEqual(Array(2).fill({ published: true, suspended_at: null }));
  });
});
