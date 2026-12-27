import { and, eq, inArray, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { pg } from "./client";
import { runDemoSeedJob } from "./demo-seed-job";
import { DEMO_PAGES } from "./demo-shop-page";
import { ALL_DEMO_SHOPS } from "./demo-shops";
import { accounts, MediaRole, shopMedia, shopReels, shops } from "./schema";
import { publicShop, saveShopMedia } from "./service-shop";
import { addUploadedReel, reelsOf, saveWall } from "./shop-community";
import { publishedShopPage } from "./shop-page-versions";
import { freshDatabase, freshEmptyDatabase } from "./test/db";

type TestDatabase = Awaited<ReturnType<typeof freshDatabase>>;

let t: TestDatabase;
beforeAll(async () => {
  t = await freshDatabase();
});
afterAll(async () => t.drop());

/** Runs the job on a test database and keeps what it printed. One connection, as on dev: the pool there holds two, and the site uses one. */
async function run(database: TestDatabase, environment: string | undefined = "dev") {
  const lines: string[] = [];
  const options = { ...database.pool.options, max: 1 };
  const done = await runDemoSeedJob({
    environment,
    openPool: () => new pg.Pool(options),
    print: (line) => lines.push(line),
  });
  return { done, lines };
}

/** Every row of every application table, one fingerprint per table: a run that changes one value changes it. */
async function everyRow({ pool }: TestDatabase): Promise<Record<string, string>> {
  const { rows } = await pool.query<{ name: string }>(
    `SELECT format('%I.%I', schemaname, tablename) AS name FROM pg_tables
      WHERE schemaname NOT IN ('pg_catalog', 'information_schema') ORDER BY 1`,
  );
  const out: Record<string, string> = {};
  for (const { name } of rows) {
    const content = await pool.query<{ hash: string }>(
      `SELECT count(*) || ':' || md5(coalesce(string_agg(r::text, '|' ORDER BY r::text), '')) AS hash FROM ${name} r`,
    );
    out[name] = content.rows[0]!.hash;
  }
  return out;
}

const rowsOf = (ids: string[]) => t.db.select().from(shops).where(inArray(shops.id, ids)).orderBy(shops.id);

async function publishedShop(email: string, slug: string) {
  const [owner] = await t.db.insert(accounts).values({ email }).returning({ id: accounts.id });
  const [shop] = await t.db
    .insert(shops)
    .values({
      name: "Salon",
      legalName: "Salon",
      address: "1 rue Test",
      kind: "services",
      registrant: false,
      slug,
      ownerId: owner!.id,
      published: true,
    })
    .returning({ id: shops.id });
  return { ownerId: owner!.id, shopId: shop!.id };
}

describe("the demo seed that runs after each deploy to dev (krizaka-internal#8204)", () => {
  it("brings back every demo shop closed by an unverified owner, and says it with counts only", async () => {
    await run(t);
    const emails = ALL_DEMO_SHOPS.map((d) => d.ownerEmail);
    await t.db.update(accounts).set({ emailVerifiedAt: null }).where(inArray(accounts.email, emails));
    expect(await publicShop(t.db, "cedre-ciseaux")).toBeNull();

    const { done, lines } = await run(t);
    expect(done).toBe(true);
    for (const demo of ALL_DEMO_SHOPS) expect(await publicShop(t.db, demo.shop.slug), demo.shop.slug).not.toBeNull();
    expect(lines).toEqual([
      "seed-demos: before: demo shops public 0 / 30, demo addresses held by another owner 0, other published shops closed by the gate 0",
      "seed-demos: after: demo shops public 30 / 30, demo addresses held by another owner 0, other published shops closed by the gate 0",
      "seed-demos: done",
    ]);
  });

  it("changes no row on a second run, in any table", async () => {
    await run(t);
    const before = await everyRow(t);
    expect((await run(t)).done).toBe(true);
    expect(await everyRow(t)).toEqual(before);
  });

  it("leaves a shop that is not ours as it was: an unverified owner's, and one that holds a demo address", async () => {
    const own = await publishedShop("someone@example.test", "salon-someone");
    await t.db.delete(shops).where(eq(shops.slug, "encre-vive"));
    const holder = await publishedShop("holder@example.test", "encre-vive");
    const ids = [own.shopId, holder.shopId];
    const before = await rowsOf(ids);

    const { done, lines } = await run(t);
    expect(done).toBe(true);
    expect(await rowsOf(ids)).toEqual(before);
    const owners = await t.db
      .select({ verified: accounts.emailVerifiedAt })
      .from(accounts)
      .where(inArray(accounts.id, [own.ownerId, holder.ownerId]));
    expect(owners).toEqual([{ verified: null }, { verified: null }]);
    expect(lines[1]).toBe(
      "seed-demos: after: demo shops public 29 / 30, demo addresses held by another owner 1, other published shops closed by the gate 2",
    );
    expect(lines).toContain("seed-demos: ERROR 1 demo shop(s) still closed");
  });
});

describe("the dog walker's photos on dev (krizaka-internal#8242)", () => {
  const SLUG = "pattes-saint-henri";
  const capture = "https://krizaka-assets.b-cdn.net/sites/folioviv/tour/phone-client.c5b88410f9.jpg";
  const photo = { url: capture, altFr: "Une capture", altEn: "A capture" };
  const gallery = async () => {
    const [shop] = await t.db.select({ id: shops.id }).from(shops).where(eq(shops.slug, SLUG));
    const held = await t.db.select().from(shopMedia).where(eq(shopMedia.shopId, shop!.id)).orderBy(shopMedia.position);
    return held.filter((m) => m.role === MediaRole.Gallery).map((m) => m.url);
  };

  it("leaves a shop that holds her address without being the demo", async () => {
    const holder = await publishedShop("walker-holder@example.test", SLUG);
    await saveShopMedia(t.db, holder.shopId, { gallery: [photo] });
    expect((await run(t)).done).toBe(true);
    expect(await gallery()).toEqual([capture]);
  });

  it("replaces the captures of our app by the demo's photos, whoever the deployment made her owner, once", async () => {
    await t.db.update(shops).set({ showcase: true }).where(eq(shops.slug, SLUG));
    const { lines } = await run(t);
    expect(lines).toContain("seed-demos: the dog walker's photos: replaced");
    expect(lines).toContain("seed-demos: the dog walker's page: published");
    const { page } = await publishedShopPage(t.db, await walkerId());
    expect(page.sections.find((section) => section.type === "hero")?.variant).toBe("identity");
    const demo = DEMO_PAGES.find((d) => d.slug === SLUG)!;
    expect(await gallery()).toEqual(demo.gallery.map((g) => g.url));

    const before = await everyRow(t);
    const again = await run(t);
    expect(again.lines).toContain("seed-demos: the dog walker's photos: already there");
    expect(again.lines).toContain("seed-demos: the dog walker's page: already there");
    expect(await everyRow(t)).toEqual(before);
  });

  const own = (name: string) => ({
    url: `https://krizaka-assets.b-cdn.net/user/folioviv/shops/1/${name}.webp`,
    altFr: "Ma photo",
    altEn: "My photo",
    captionFr: "Mes mots",
  });
  const walkerId = async () => (await t.db.select({ id: shops.id }).from(shops).where(eq(shops.slug, SLUG)))[0]!.id;
  const photos = async () =>
    t.db
      .select()
      .from(shopMedia)
      .where(eq(shopMedia.shopId, await walkerId()))
      .orderBy(shopMedia.position);

  it("changes no photo of an owner who added one of her own", async () => {
    const demo = DEMO_PAGES.find((d) => d.slug === SLUG)!;
    await saveShopMedia(t.db, await walkerId(), {
      cover: demo.cover,
      gallery: [own("a"), ...demo.gallery.slice(0, 2)],
    });
    const before = await photos();
    expect((await run(t)).lines).toContain("seed-demos: the dog walker's photos: already there");
    expect(await photos()).toEqual(before);
  });

  it("takes out a capture of our app beside the owner's own photos, which stay as they are", async () => {
    await saveShopMedia(t.db, await walkerId(), { cover: own("cover"), gallery: [photo, own("a"), own("b")] });
    const owned = (await photos()).filter((m) => m.url.includes("/user/"));
    expect((await run(t)).lines).toContain("seed-demos: the dog walker's photos: replaced");
    expect(await photos()).toEqual(owned);
  });

  it("gives the demo's photos to a shop that holds none", async () => {
    await saveShopMedia(t.db, await walkerId(), {});
    expect((await run(t)).lines).toContain("seed-demos: the dog walker's photos: replaced");
    expect(await gallery()).toEqual(DEMO_PAGES.find((d) => d.slug === SLUG)!.gallery.map((g) => g.url));
  });

  it("says when it removed a video, corrected its title or filled a wall, and nothing when it did not", async () => {
    const id = await walkerId();
    await t.db
      .update(shopReels)
      .set({ titleFr: "La semaine au salon", titleEn: "A week at the shop" })
      .where(and(eq(shopReels.shopId, id), eq(shopReels.kind, "upload")));
    await addUploadedReel(t.db, id, {
      mp4Url: "https://krizaka-assets.b-cdn.net/sites/folioviv/tour/report.b1f25d285f.mp4",
      webmUrl: null,
      posterUrl: null,
      seconds: 7,
      titleFr: "",
      titleEn: "",
    });
    await saveWall(t.db, id, { texture: "plaster", items: [] }, 24);
    const said = (lines: string[]) => lines.filter((l) => l.includes("videos removed"));
    expect(said((await run(t)).lines)).toEqual([
      "seed-demos: the demo shops' pages: videos removed 1, video titles corrected 1, walls filled 1",
    ]);
    expect((await reelsOf(t.db, id)).map((r) => r.titleFr)).not.toContain("La semaine au salon");
    expect(said((await run(t)).lines)).toEqual([]);
  });

  it("sets the owners' switches before the walker's photos: a failure on her shop leaves them set", async () => {
    await saveShopMedia(t.db, await walkerId(), {});
    const [owner] = await t.db
      .select({ id: accounts.id })
      .from(accounts)
      .where(eq(accounts.email, ALL_DEMO_SHOPS[0]!.ownerEmail));
    await t.db.execute(sql`DELETE FROM app_settings WHERE scope = 'user' AND scope_id = ${owner!.id}`);
    await t.db.execute(sql`ALTER TABLE shop_media ADD CONSTRAINT closed CHECK (url NOT LIKE '%/pets-%')`);
    try {
      expect((await run(t)).lines.at(-1)).toBe("seed-demos: ERROR while seeding the dog walker's shop: 23514");
      const { rows } = await t.pool.query("SELECT 1 FROM app_settings WHERE scope = 'user' AND scope_id = $1", [
        owner!.id,
      ]);
      expect(rows).toHaveLength(1);
    } finally {
      await t.db.execute(sql`ALTER TABLE shop_media DROP CONSTRAINT closed`);
    }
  });
});

describe("the demo seed job refuses, and says why without a private word", () => {
  it.each([undefined, "", "prod", "staging", "DEV"])(
    "opens no connection when the environment is %s",
    async (value) => {
      const lines: string[] = [];
      const done = await runDemoSeedJob({
        environment: value,
        openPool: () => {
          throw new Error("a connection was opened");
        },
        print: (line) => lines.push(line),
      });
      expect(done).toBe(false);
      expect(lines).toEqual(["seed-demos: ERROR refused: APP_ENVIRONMENT is not dev, nothing was opened or written"]);
    },
  );

  it("applies no migration and writes nothing when the schema is behind", async () => {
    const behind = await freshDatabase();
    try {
      await behind.pool.query(
        "DELETE FROM drizzle.__drizzle_migrations WHERE created_at = (SELECT max(created_at) FROM drizzle.__drizzle_migrations)",
      );
      const before = await everyRow(behind);
      const { done, lines } = await run(behind);
      expect(done).toBe(false);
      expect(lines).toEqual(["seed-demos: ERROR 1 migration(s) not applied yet: nothing was written"]);
      expect(await everyRow(behind)).toEqual(before);
    } finally {
      await behind.drop();
    }
  });

  it("sees a migration the database skipped, even when a later one is applied", async () => {
    const skipped = await freshDatabase();
    try {
      await skipped.pool.query(
        "DELETE FROM drizzle.__drizzle_migrations WHERE created_at = (SELECT min(created_at) FROM drizzle.__drizzle_migrations)",
      );
      const { done, lines } = await run(skipped);
      expect(done).toBe(false);
      expect(lines).toEqual(["seed-demos: ERROR 1 migration(s) not applied yet: nothing was written"]);
    } finally {
      await skipped.drop();
    }
  });

  it("names the step and the error's code, never the query, its values or the connection", async () => {
    const empty = await freshEmptyDatabase();
    try {
      const { done, lines } = await run(empty);
      expect(done).toBe(false);
      expect(lines).toEqual(["seed-demos: ERROR while reading the schema: 42P01"]);
    } finally {
      await empty.drop();
    }
    const lines: string[] = [];
    await runDemoSeedJob({
      environment: "dev",
      openPool: () => new pg.Pool({ connectionString: "postgres://someone:private@127.0.0.1:1/shop" }),
      print: (line) => lines.push(line),
    });
    expect(lines).toEqual(["seed-demos: ERROR while reading the schema: ECONNREFUSED"]);
  });

  it("never prints an address, a name or an identifier of a shop", async () => {
    await t.db.execute(sql`ALTER TABLE shop_zones RENAME TO shop_zones_away`);
    try {
      const { done, lines } = await run(t);
      expect(done).toBe(false);
      expect(lines.at(-1)).toBe("seed-demos: ERROR while seeding the shops: 42P01");
      expect(lines.join("\n")).not.toMatch(/@|postgres|select|insert|salon|encre/i);
    } finally {
      await t.db.execute(sql`ALTER TABLE shop_zones_away RENAME TO shop_zones`);
    }
  });
});
