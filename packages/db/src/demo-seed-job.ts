import { journalEntries, pendingMigrations } from "@krizaka/db";
import { and, eq, inArray, not, notInArray, sql } from "drizzle-orm";

import journal from "../drizzle/meta/_journal.json";
import { createDb, type Db, type pg } from "./client";
import { type CommunityChanges, sumChanges } from "./demo-community";
import { setDemoOwnerFlags } from "./demo-owner-flags";
import { DEMO_PAGES, refreshWalkerShop, seedDemoPages } from "./demo-shop-page";
import { ALL_DEMO_SHOPS, type DemoShop, seedDemoShops } from "./demo-shops";
import { accounts, isPublicShop, shops } from "./schema";

export interface DemoSeedJobDeps {
  /** The deployment's stage (`APP_ENVIRONMENT`): anything but `dev` is refused before a connection is opened. */
  environment: string | undefined;
  openPool: () => pg.Pool;
  /** Where each line goes. A line holds counts, a step and an error code: never an address, a name or a query. */
  print: (line: string) => void;
}

interface DemoShopState {
  /** The demo shops whose address is free or held by their own demo owner: the only ones the job writes. */
  ours: DemoShop[];
  demoPublic: number;
  heldByOthers: number;
  /** Published shops that are not a demo of ours and that the publication gate keeps closed. */
  othersClosed: number;
}

async function readState(db: Db): Promise<DemoShopState> {
  const slugs = ALL_DEMO_SHOPS.map((d) => d.shop.slug);
  const held = await db
    .select({ id: shops.id, slug: shops.slug, owner: accounts.email, open: sql<boolean>`${isPublicShop()}` })
    .from(shops)
    .leftJoin(accounts, eq(accounts.id, shops.ownerId))
    .where(inArray(shops.slug, slugs));
  const ownerOf = new Map(ALL_DEMO_SHOPS.map((d) => [d.shop.slug, d.ownerEmail]));
  const demos = held.filter((h) => h.slug !== null && h.owner === ownerOf.get(h.slug));
  const taken = new Set(held.filter((h) => !demos.includes(h)).map((h) => h.slug));
  const demoIds = demos.map((d) => d.id);
  const [others] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(shops)
    .where(and(eq(shops.published, true), not(isPublicShop()!), notInArray(shops.id, demoIds)));
  return {
    ours: ALL_DEMO_SHOPS.filter((d) => !taken.has(d.shop.slug)),
    demoPublic: demos.filter((d) => d.open).length,
    heldByOthers: taken.size,
    othersClosed: others?.n ?? 0,
  };
}

/**
 * How many migrations of this build the database has not applied, a skipped older one included. The site applies them when it starts;
 * the job only looks.
 */
async function countPending(db: Db): Promise<number> {
  const { rows } = await db.execute<{ key: string }>(
    sql`SELECT created_at::text AS key FROM drizzle.__drizzle_migrations`,
  );
  const applied = rows.map((row) => row.key);
  return pendingMigrations(journalEntries(journal), applied).length;
}

/** The code of an error, or its class: a message can hold the query with its values, or the server's address. */
function codeOf(error: unknown): string {
  const cause = error instanceof Error && error.cause ? error.cause : error;
  if (typeof cause === "object" && cause && "code" in cause && typeof cause.code === "string") return cause.code;
  return cause instanceof Error ? cause.name : "unknown";
}

const countsLine = (when: string, s: DemoShopState) =>
  `${when}: demo shops public ${s.demoPublic} / ${ALL_DEMO_SHOPS.length}, ` +
  `demo addresses held by another owner ${s.heldByOthers}, other published shops closed by the gate ${s.othersClosed}`;

/** What the run removed from the demo shops' pages or put back on them; null when it left them as they were. */
function changesLine(all: readonly CommunityChanges[]): string | null {
  const { videosRemoved, titlesCorrected, wallsFilled } = sumChanges(all);
  if (videosRemoved + titlesCorrected + wallsFilled === 0) return null;
  return `the demo shops' pages: videos removed ${videosRemoved}, video titles corrected ${titlesCorrected}, walls filled ${wallsFilled}`;
}

/**
 * Seeds the fictional demo shops from inside the dev app, after each deploy (krizaka-internal#8204). It writes only the demo shops
 * and their `.test` owners, changes nothing it already holds, and applies no migration. It never throws: false means it printed an
 * ERROR line.
 */
export async function runDemoSeedJob({ environment, openPool, print }: DemoSeedJobDeps): Promise<boolean> {
  const say = (line: string) => print(`seed-demos: ${line}`);
  if (environment !== "dev") {
    say("ERROR refused: APP_ENVIRONMENT is not dev, nothing was opened or written");
    return false;
  }
  const pool = openPool();
  // A connection lost between two queries is reported by the next query; without a listener it would end the process.
  pool.on("error", () => undefined);
  const db = createDb(pool);
  let step = "reading the schema";
  try {
    const pending = await countPending(db);
    if (pending > 0) {
      say(`ERROR ${pending} migration(s) not applied yet: nothing was written`);
      return false;
    }
    step = "counting the shops";
    const before = await readState(db);
    say(countsLine("before", before));
    step = "seeding the shops";
    const seeded = await seedDemoShops(db, before.ours);
    step = "seeding the pages";
    const slugs = new Set(before.ours.map((d) => d.shop.slug));
    await seedDemoPages(
      db,
      DEMO_PAGES.filter((page) => slugs.has(page.slug)),
    );
    step = "setting the owners' switches";
    await setDemoOwnerFlags(db, before.ours);
    step = "seeding the dog walker's shop";
    const walker = await refreshWalkerShop(db);
    if (walker) {
      say(`the dog walker's photos: ${walker.replaced ? "replaced" : "already there"}`);
      say(`the dog walker's page: ${walker.published ? "published" : "already there"}`);
    }
    const changed = changesLine([...seeded.map((s) => s.community), ...(walker ? [walker.community] : [])]);
    if (changed) say(changed);
    step = "counting the shops again";
    const after = await readState(db);
    say(countsLine("after", after));
    const closed = ALL_DEMO_SHOPS.length - after.demoPublic;
    if (closed > 0) say(`ERROR ${closed} demo shop(s) still closed`);
    else say("done");
    return true;
  } catch (error) {
    say(`ERROR while ${step}: ${codeOf(error)}`);
    return false;
  } finally {
    await pool.end().catch(() => undefined);
  }
}
