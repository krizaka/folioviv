import { seedDemoShops } from "@folioviv/db";

import { db, pool } from "@/lib/db";

/** This lock's number: any other than the migrations' (73193). */
const DEMO_SEED_LOCK = 73194;

/** The demo shops for an integration test. The files run at once on one database: on an empty one, two seeds would each create the shops. */
export async function seedDemoShopsAlone(): Promise<void> {
  const session = await pool().connect();
  try {
    await session.query("SELECT pg_advisory_lock($1)", [DEMO_SEED_LOCK]);
    await seedDemoShops(db());
  } finally {
    await session.query("SELECT pg_advisory_unlock($1)", [DEMO_SEED_LOCK]).catch(() => undefined);
    session.release();
  }
}
