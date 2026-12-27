import { randomUUID } from "node:crypto";

import { publicShop } from "@folioviv/db";
import { seedDemoShop } from "@folioviv/db/seed";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { apiCall, behindTheOwnerRows, LOCK_TEST, openBookableShop, testAccount } from "@/app/api/test-api";
import { DELETE as removeMember, PATCH as changeRole } from "@/app/api/walker/team/members/[accountId]/route";

import {
  auditLog,
  deleteAccount,
  exportAccount,
  listUsers,
  revokeUserSessions,
  setUserRole,
  setUserStatus,
  userDetail,
} from "./admin";
import { invoicesOverview, ledgerChecks, shopsOverview } from "./admin-content";
import { db, migrate, pool, query } from "./db";
import { operations } from "./operations";
import { createSession } from "./session";

/** The administration against a real PostgreSQL (CI's service; locally `DATABASE_IT=1 DATABASE_URL=… pnpm test`). */
const enabled = process.env.DATABASE_IT === "1" && !!process.env.DATABASE_URL;

describe.runIf(enabled)("administration", () => {
  // Unique across test files run in parallel: two files starting in the same millisecond collided on accounts_email_unique.
  const stamp = `${Date.now()}-${randomUUID().slice(0, 8)}`;
  let admin: { id: string; email: string };
  let merchant: { id: string; email: string };
  let plain: { id: string; email: string };

  beforeAll(async () => {
    await migrate();
    const make = async (email: string, role: string) =>
      (
        await query<{ id: string }>(
          "INSERT INTO accounts (email, role, password_hash) VALUES ($1, $2, 'x') RETURNING id",
          [email, role],
        )
      )[0]!.id;
    admin = { id: await make(`adm-${stamp}@folioviv.test`, "ADMIN"), email: `adm-${stamp}@folioviv.test` };
    merchant = { id: await make(`mer-${stamp}@folioviv.test`, "USER"), email: `mer-${stamp}@folioviv.test` };
    plain = { id: await make(`pla-${stamp}@folioviv.test`, "USER"), email: `pla-${stamp}@folioviv.test` };
    await seedDemoShop(db(), merchant.email);
  });
  afterAll(async () => {
    await query("DELETE FROM accounts WHERE id = ANY($1) OR email LIKE $2", [
      [admin.id, plain.id],
      `%-${stamp}@folioviv.test`,
    ]);
    await pool().end();
  });

  it("lists the accounts with the shops they own, and one account's detail", async () => {
    expect((await listUsers()).find((u) => u.id === merchant.id)).toMatchObject({
      role: "USER",
      status: "ACTIVE",
      shops: 1,
    });
    expect(await userDetail(merchant.id)).toMatchObject({ email: merchant.email, sessions: 0 });
  });

  it("reads the shops, the invoices with their ledger check, and the monthly ledger checks", async () => {
    const shop = (await shopsOverview()).find((s) => s.owner === merchant.email);
    expect(shop).toMatchObject({ name: "Salon Laurier", registrant: true, invoices: 1 });
    const invoices = (await invoicesOverview()).filter((i) => i.shop === "Salon Laurier");
    expect(invoices.length).toBeGreaterThanOrEqual(1);
    expect(invoices.every((i) => i.ledgerOk && i.totalCents === i.subtotalCents + i.gstCents + i.qstCents)).toBe(true);
    const months = (await ledgerChecks()).filter((c) => c.shop === "Salon Laurier");
    expect(months.length).toBeGreaterThanOrEqual(1);
    expect(months.every((c) => c.ok)).toBe(true);
  });

  it("reads the operations figures: the ledger agrees with the invoices", async () => {
    const ops = await operations();
    expect(ops.connections.open).toBeGreaterThan(0);
    expect(ops.invoiceMismatches).toBe(0);
    expect(ops.monthMismatches).toBe(0);
  });

  it("suspends, restores, grants and withdraws the role, ends sessions — never on yourself", async () => {
    await createSession(plain.id, { ip: "203.0.113.7", userAgent: "vitest" });
    expect((await setUserStatus(admin, plain.id, "SUSPENDED")).sessions).toBe(0);
    expect((await setUserStatus(admin, plain.id, "ACTIVE")).status).toBe("ACTIVE");
    await expect(setUserStatus(admin, admin.id, "SUSPENDED")).rejects.toMatchObject({ status: 409 });
    await expect(setUserRole(admin, admin.id, "USER")).rejects.toMatchObject({ status: 409 });
    expect((await setUserRole(admin, plain.id, "ADMIN")).role).toBe("ADMIN");
    expect((await setUserRole(admin, plain.id, "USER")).role).toBe("USER");
    await createSession(plain.id, { ip: "203.0.113.8", userAgent: "vitest" });
    expect((await revokeUserSessions(admin, plain.id)).revoked).toBe(1);
    expect((await auditLog(20, plain.id)).map((e) => e.action)).toEqual(
      expect.arrayContaining([
        "admin.user_suspended",
        "admin.user_restored",
        "admin.user_role_changed",
        "admin.sessions_revoked",
      ]),
    );
  });

  it("exports an account with its shops, never its password hash", async () => {
    const out = await exportAccount(admin, merchant.id);
    expect(JSON.stringify(out)).not.toContain("password");
    expect(out).toMatchObject({
      format: "folioviv-account-export/1",
      account: { email: merchant.email },
      shops: [{ name: "Salon Laurier" }],
    });
  });

  it("erases an account without a shop; refuses one that owns a shop (invoices are kept six years)", async () => {
    await expect(deleteAccount(admin, merchant.id, merchant.email)).rejects.toMatchObject({
      status: 409,
      body: { code: "RETENTION_REQUIRED" },
    });
    await expect(deleteAccount(admin, plain.id, "someone@else.test")).rejects.toMatchObject({
      status: 409,
      body: { code: "CONFIRM_MISMATCH" },
    });
    await expect(deleteAccount(admin, admin.id, admin.email)).rejects.toMatchObject({
      status: 409,
      body: { code: "SELF_DELETE" },
    });
    await query(
      "INSERT INTO audit_log (actor_id, actor_label, action, ip) VALUES ($1, $2, 'auth.sign_in', '203.0.113.7')",
      [plain.id, plain.email],
    );
    expect(await deleteAccount(admin, plain.id, plain.email.toUpperCase())).toEqual({ deleted: true });
    await expect(userDetail(plain.id)).rejects.toMatchObject({ status: 404 });
    for (const row of await query<{ actor_label: string; ip: string | null }>(
      "SELECT actor_label, ip FROM audit_log WHERE actor_id = $1",
      [plain.id],
    ))
      expect(row).toEqual({ actor_label: "deleted account", ip: null });
  });

  // ── Who owns a shop today: its `owner` members, not the account that created it (krizaka-internal#8265) ──

  const ownersOf = async (shopId: string) =>
    (
      await query<{ id: string }>(
        "SELECT account_id AS id FROM memberships WHERE scope_id = $1 AND role = 'owner' ORDER BY account_id",
        [shopId],
      )
    ).map((row) => row.id);

  /** A published shop created by one account, with a second owner. */
  const sharedShop = async (tag: string) => {
    const creator = await testAccount(`creator-${tag}`, stamp);
    const partner = await testAccount(`partner-${tag}`, stamp);
    const slug = `shared-${tag}-${stamp}`.slice(0, 40).replace(/-$/, "");
    const { shopId } = await openBookableShop(creator.token, `Atelier ${tag}`, slug);
    await query("INSERT INTO memberships (scope_id, account_id, role, created_at) VALUES ($1, $2, 'owner', now())", [
      shopId,
      partner.id,
    ]);
    return { creator, partner, shopId, slug };
  };
  const removeFrom = (shopId: string, by: { token: string }, target: { id: string }) =>
    apiCall(removeMember, "DELETE", `/x?shopId=${shopId}`, { token: by.token, params: { accountId: target.id } });

  it("refuses to delete the last owner of a shop someone else created, and names the shop", async () => {
    const { creator, partner, shopId } = await sharedShop("last");
    expect((await removeFrom(shopId, creator, creator)).status).toBe(200);
    await expect(deleteAccount(admin, partner.id, partner.email)).rejects.toMatchObject({
      status: 409,
      body: { code: "RETENTION_REQUIRED", shops: [{ id: shopId, name: "Atelier last" }] },
    });
    expect(await ownersOf(shopId)).toEqual([partner.id]);
  });

  it("refuses to delete the account a shop without any owner member still goes by", async () => {
    const { creator, shopId } = await sharedShop("memberless");
    await query("DELETE FROM memberships WHERE scope_id = $1", [shopId]);
    await expect(deleteAccount(admin, creator.id, creator.email)).rejects.toMatchObject({
      status: 409,
      body: { code: "RETENTION_REQUIRED", shops: [{ id: shopId, name: "Atelier memberless" }] },
    });
    expect(await query("SELECT id FROM accounts WHERE id = $1", [creator.id])).toHaveLength(1);
  });

  it("deletes the creator who left; the shop stays public with its remaining owner, and says nothing about the person", async () => {
    const { creator, partner, shopId, slug } = await sharedShop("left");
    await query("UPDATE shops SET bio_fr = 'Mathilde coupe ici.', public_phone = '514 555 0142' WHERE id = $1", [
      shopId,
    ]);
    expect((await removeFrom(shopId, creator, creator)).status).toBe(200);
    expect(await deleteAccount(admin, creator.id, creator.email)).toEqual({ deleted: true });
    expect(await publicShop(db(), slug)).toMatchObject({ shop: { id: shopId, bioFr: null, publicPhone: null } });
    expect(await ownersOf(shopId)).toEqual([partner.id]);
  });

  it("deletes one of two owners: the shop is handed to the other, with an audit line that names no one", async () => {
    const { creator, partner, shopId, slug } = await sharedShop("two");
    expect(await deleteAccount(admin, creator.id, creator.email)).toEqual({ deleted: true });
    expect(await publicShop(db(), slug)).toMatchObject({ shop: { id: shopId } });
    const trail = await query(
      "SELECT actor_id, detail FROM audit_log WHERE action = 'shop.handed_over' AND target_id = $1",
      [shopId],
    );
    expect(trail).toEqual([{ actor_id: admin.id, detail: { from: creator.id, to: partner.id } }]);
  });

  it(
    "a change of role and the deletion of the account at the same time leave the shop an owner",
    LOCK_TEST,
    async () => {
      const { creator, partner, shopId } = await sharedShop("race");
      const settled = await behindTheOwnerRows(shopId, [
        () =>
          apiCall(changeRole, "PATCH", `/x?shopId=${shopId}`, {
            token: creator.token,
            params: { accountId: creator.id },
            json: { role: "manager" },
          }),
        () => deleteAccount(admin, partner.id, partner.email),
      ]);
      expect(settled).toMatchObject([
        { status: "fulfilled", value: { status: 200 } },
        { status: "rejected", reason: { status: 409, body: { code: "RETENTION_REQUIRED" } } },
      ]);
      expect(await ownersOf(shopId)).toEqual([partner.id]);
    },
  );

  it("two owners deleted at the same time: one goes, the last one is refused", LOCK_TEST, async () => {
    const { creator, partner, shopId } = await sharedShop("both");
    const settled = await behindTheOwnerRows(shopId, [
      () => deleteAccount(admin, creator.id, creator.email),
      () => deleteAccount(admin, partner.id, partner.email),
    ]);
    expect(settled.map((one) => one.status)).toEqual(["fulfilled", "rejected"]);
    expect(await ownersOf(shopId)).toEqual([partner.id]);
  });

  it("the list, the detail and the export count the same shops: those the account owns today", async () => {
    const { creator, partner, shopId } = await sharedShop("count");
    expect((await removeFrom(shopId, creator, creator)).status).toBe(200);
    for (const [account, owned] of [
      [creator, []],
      [partner, [shopId]],
    ] as const) {
      expect((await listUsers()).find((user) => user.id === account.id)?.shops).toBe(owned.length);
      expect((await userDetail(account.id)).shops).toBe(owned.length);
      const { shops } = (await exportAccount(admin, account.id)) as { shops: { id: string }[] };
      expect(shops.map((shop) => shop.id)).toEqual(owned);
    }
  });
});
