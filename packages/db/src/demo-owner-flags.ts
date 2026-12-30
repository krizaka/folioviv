import { defineSettings, flag, postgresSettings, SCOPE } from "@krizaka/settings";
import { inArray } from "drizzle-orm";

import type { Db } from "./client";
import { ALL_DEMO_SHOPS, type DemoShop } from "./demo-shops";
import { accounts } from "./schema";

/** The per-person switches the demo shops' owners wear on a seeded database (local = deployed), and never everyone. */
export const DEMO_OWNER_FLAGS = { "features.cahierStorefront": true } as const;

const definition = defineSettings({
  "features.cahierStorefront": flag("features", false, [SCOPE.global, SCOPE.user]),
});

/**
 * Sets each switch for the demo shops' owners, through the settings service the console uses, so each change is audited. A switch
 * already at its value is left alone: a second run writes nothing, not even an audit line. Returns how many were changed.
 */
export async function setDemoOwnerFlags(db: Db, demos: readonly DemoShop[] = ALL_DEMO_SHOPS): Promise<number> {
  const service = postgresSettings(definition, {
    query: async (sql, params) => (await db.$client.query(sql, params as unknown[])).rows,
    clock: () => performance.now(),
  });
  const emails = demos.map((d) => d.ownerEmail);
  const owners = await db.select({ id: accounts.id }).from(accounts).where(inArray(accounts.email, emails));
  // The database's clock dates the change, as it dates the owner's verification (`verifyDemoOwner`).
  const clock = await db.$client.query<{ now: Date }>("SELECT now() AS now");
  const now = clock.rows[0]!.now;
  let changed = 0;
  for (const owner of owners) {
    const scope = { scope: SCOPE.user, id: owner.id };
    const held = await service.overrides(scope);
    for (const [key, value] of Object.entries(DEMO_OWNER_FLAGS)) {
      if (held[key as keyof typeof DEMO_OWNER_FLAGS] === value) continue;
      await service.set({ id: null, label: "seed-demo-flags" }, scope, key, value, now);
      changed += 1;
    }
  }
  return changed;
}
