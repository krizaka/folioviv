import { eq, inArray, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { setDemoOwnerFlags } from "./demo-owner-flags";
import { ALL_DEMO_SHOPS, DEMO_SHOPS, seedDemoShops } from "./demo-shops";
import { accounts } from "./schema";
import { freshDatabase } from "./test/db";
import { account, NOW } from "./test/fixtures";

let t: Awaited<ReturnType<typeof freshDatabase>>;
beforeAll(async () => {
  t = await freshDatabase();
});
afterAll(async () => t.drop());

const switches = async () =>
  (await t.db.execute(sql`SELECT scope, scope_id, key, value FROM app_settings ORDER BY scope_id`)).rows;

describe("the demo owners' switches (local = deployed)", () => {
  it("gives each demo owner the notebook storefront, nobody else, and writes nothing on a second run", async () => {
    await account(t.db, "someone@example.test");
    await seedDemoShops(t.db);
    expect(await setDemoOwnerFlags(t.db, NOW)).toBe(DEMO_SHOPS.length);
    const emails = DEMO_SHOPS.map((d) => d.ownerEmail);
    const owners = await t.db.select({ id: accounts.id }).from(accounts).where(inArray(accounts.email, emails));
    const expected = owners
      .map((o) => ({ scope: "user", scope_id: o.id, key: "features.cahierStorefront", value: true }))
      .sort((a, b) => a.scope_id.localeCompare(b.scope_id));
    expect(await switches()).toEqual(expected);

    expect(await setDemoOwnerFlags(t.db, NOW)).toBe(0);
    const trail = await t.db.execute(
      sql`SELECT count(*)::int AS n FROM settings_audit WHERE actor_label = 'seed-demo-flags'`,
    );
    expect(trail.rows).toEqual([{ n: DEMO_SHOPS.length }]);
  });

  it("puts back a switch that was turned off", async () => {
    const [owner] = await t.db.select().from(accounts).where(eq(accounts.email, DEMO_SHOPS[0]!.ownerEmail));
    await t.db.execute(sql`UPDATE app_settings SET value = 'false'::jsonb WHERE scope_id = ${owner!.id}`);
    expect(await setDemoOwnerFlags(t.db, NOW)).toBe(1);
  });

  it("only knows the seed's own .test addresses", () => {
    for (const demo of ALL_DEMO_SHOPS) expect(demo.ownerEmail).toMatch(/@folioviv\.test$/);
  });
});
