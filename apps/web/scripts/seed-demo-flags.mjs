#!/usr/bin/env node
// The per-person switches of the demo shops' owners, on a seeded database (local, CI), after `seed:demos`: `setDemoOwnerFlags`, the function
// the dev deployment's own job runs (packages/db/src/demo-seed-job.ts). Audited, idempotent.
//
//   DATABASE_URL=… pnpm --filter @folioviv/web exec tsx scripts/seed-demo-flags.mjs     (the database is the one `seed:demos` used)
import { createDb, pg, poolConfig, setDemoOwnerFlags } from "@folioviv/db";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is missing");
const pool = new pg.Pool(poolConfig(url, process.env.DATABASE_CA_CERT, 2));
try {
  console.log(`seed-demo-flags: ${await setDemoOwnerFlags(createDb(pool), new Date())} switch(es) changed`);
} finally {
  await pool.end();
}
