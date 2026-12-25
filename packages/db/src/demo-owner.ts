import { and, eq, isNull, sql } from "drizzle-orm";

import type { Db } from "./client";
import { accounts } from "./schema";

/**
 * A demo shop's owner is a verified, active account, so the publication gate (`isPublicShop`) keeps the demo shops public.
 * The accounts come from the QA scripts, which do not always verify the e-mail; the seed that attaches a shop does it.
 */
export async function verifyDemoOwner(db: Db, accountId: string): Promise<void> {
  await db
    .update(accounts)
    .set({ emailVerifiedAt: sql`now()` })
    .where(and(eq(accounts.id, accountId), isNull(accounts.emailVerifiedAt)));
}
