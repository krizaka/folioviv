import { type FramePaper, shopTypeOf, starterFor } from "@folioviv/core";
import { migrateShopPage, parseShopPage, type ShopPage, type ShopPageIssue } from "@krizaka/ui/shop";
import { and, desc, eq, inArray, sql } from "drizzle-orm";

import type { Db } from "./client";
import { ShopError } from "./errors";
import { shopPage, shopPageVersions, shops } from "./schema";
import { type TextWriters, writersAfter } from "./text-writers";
import type { TransactionQuery } from "./transaction";

/**
 * The shop page as a document (folioviv#400): one draft, one published (the page itself), the older ones archived. A write validates with
 * `parseShopPage` (after `migrateShopPage`, so an old schema is brought forward); every read does the same, so a stored document of an older
 * schema still renders. Every function takes the shop it works on: another shop's version is simply not found.
 */

/** How many archived versions a shop keeps (the oldest beyond are deleted on publish). @fixed: ADR-007 §6, history is bounded. */
export const SHOP_PAGE_ARCHIVE_KEEP = 20;

export class ShopPageInvalidError extends ShopError {
  constructor(readonly issues: ShopPageIssue[]) {
    super("AK_SHOP_PAGE_INVALID", issues.map((i) => `${i.path}: ${i.message}`).join("; "));
  }
}

/** A document as the page reads it: brought to the current schema, then validated. Throws `ShopPageInvalidError` (the 422's issues, with their paths). */
export function readShopPage(input: unknown): ShopPage {
  const migrated = migrateShopPage(input);
  if (!migrated.ok) throw new ShopPageInvalidError([{ path: "schema", message: migrated.reason }]);
  const parsed = parseShopPage(migrated.doc);
  if (!parsed.ok) throw new ShopPageInvalidError(parsed.issues);
  return parsed.page;
}

export interface ShopPageVersionRow {
  id: string;
  version: number;
  status: "draft" | "published" | "archived";
  authorId: string | null;
  createdAt: Date;
  publishedAt: Date | null;
}
const listColumns = {
  id: shopPageVersions.id,
  version: shopPageVersions.version,
  status: shopPageVersions.status,
  authorId: shopPageVersions.authorId,
  createdAt: shopPageVersions.createdAt,
  publishedAt: shopPageVersions.publishedAt,
};

async function tradeOf(db: Db, shopId: string): Promise<ReturnType<typeof shopTypeOf>> {
  const [row] = await db
    .select({ businessType: shops.businessType, shopType: shopPage.shopType })
    .from(shops)
    .leftJoin(shopPage, eq(shopPage.shopId, shops.id))
    .where(eq(shops.id, shopId));
  if (!row) throw new ShopError("AK_NOT_FOUND");
  return shopTypeOf(row.businessType, row.shopType);
}

async function documentOf(db: Db, shopId: string, status: "draft" | "published") {
  const [row] = await db
    .select()
    .from(shopPageVersions)
    .where(and(eq(shopPageVersions.shopId, shopId), eq(shopPageVersions.status, status)));
  return row;
}

/** A stored version that could not be read, with where it failed (paths only: never the document's text). */
export interface UnreadableVersion {
  version: number;
  paths: string[];
}
export type ShopPageFallback = null | "archived" | "starter";

function readable(doc: unknown): { page: ShopPage } | { paths: string[] } {
  try {
    return { page: readShopPage(doc) };
  } catch (error) {
    if (error instanceof ShopPageInvalidError) {
      return { paths: error.issues.map((issue) => issue.path) };
    }
    throw error;
  }
}

/**
 * The public page's document: the published one; if it cannot be read, the newest readable archived version, then the trade's starter
 * (also the answer for a shop that never saved a page). `fallback` says which was served, `unreadable` which versions were skipped.
 * Nothing is written on a read.
 */
export async function publishedShopPage(
  db: Db,
  shopId: string,
): Promise<{ page: ShopPage; version: number | null; fallback: ShopPageFallback; unreadable: UnreadableVersion[] }> {
  const row = await documentOf(db, shopId, "published");
  if (!row) {
    return { page: starterFor(await tradeOf(db, shopId)), version: null, fallback: null, unreadable: [] };
  }
  const first = readable(row.doc);
  if ("page" in first) {
    return { page: first.page, version: row.version, fallback: null, unreadable: [] };
  }
  const unreadable: UnreadableVersion[] = [{ version: row.version, paths: first.paths }];
  const archived = await db
    .select({ version: shopPageVersions.version, doc: shopPageVersions.doc })
    .from(shopPageVersions)
    .where(and(eq(shopPageVersions.shopId, shopId), eq(shopPageVersions.status, "archived")))
    .orderBy(desc(shopPageVersions.version))
    .limit(SHOP_PAGE_ARCHIVE_KEEP);
  for (const old of archived) {
    const read = readable(old.doc);
    if ("page" in read) {
      return { page: read.page, version: old.version, fallback: "archived", unreadable };
    }
    unreadable.push({ version: old.version, paths: read.paths });
  }
  return { page: starterFor(await tradeOf(db, shopId)), version: null, fallback: "starter", unreadable };
}

/** The composer's document: the draft, else what is published. `draft` says whether it differs from the page. */
export async function draftShopPage(
  db: Db,
  shopId: string,
): Promise<{ page: ShopPage; version: number | null; draft: boolean }> {
  const draft = await documentOf(db, shopId, "draft");
  if (draft) return { page: readShopPage(draft.doc), version: draft.version, draft: true };
  const published = await publishedShopPage(db, shopId);
  // The owner is never handed a stand-in: an unreadable published page is told, as before.
  const [skipped] = published.unreadable;
  if (published.fallback !== null && skipped) {
    throw new ShopPageInvalidError(skipped.paths.map((path) => ({ path, message: "unreadable" })));
  }
  return { page: published.page, version: published.version, draft: false };
}

async function maxVersion(db: Db, shopId: string): Promise<number> {
  const [row] = await db
    .select({ v: sql<number>`COALESCE(max(${shopPageVersions.version}), 0)::int` })
    .from(shopPageVersions)
    .where(eq(shopPageVersions.shopId, shopId));
  return row?.v ?? 0;
}

/** The « Story » sections of a stored document, of any schema: the one place of the composed page that is about the person. */
interface StorySection {
  key: string;
  type: string;
  settings: { body?: Record<string, string> };
}
const storiesOf = (doc: object): StorySection[] =>
  ((doc as { sections?: StorySection[] }).sections ?? []).filter((section) => section.type === "story");
const textName = (section: StorySection, language: string) => `${section.key}.${language}`;

/** The text of each « Story » section, by section and language. */
const storyTexts = (doc: object): Record<string, string> =>
  Object.fromEntries(
    storiesOf(doc).flatMap((section) =>
      Object.entries(section.settings.body ?? {}).map(([language, text]) => [textName(section, language), text]),
    ),
  );

/** Who wrote them: the entry of the row, or its author (a version saved before the entries existed). */
function storyWriters(row: { doc: object; storyBy: TextWriters; authorId: string | null }): TextWriters {
  const byAuthor = writersAfter([], storyTexts(row.doc), row.authorId);
  return { ...byAuthor, ...row.storyBy };
}

/**
 * Empties, in both languages, each « Story » section with a text of `isTheirs` (asked with its writer, or none on record), in every version of
 * the page: the published one, the draft, and the archived ones, which can be restored. The titles, the leads and the other sections stay. In
 * a transaction that holds the page (`lockPages`). Answers whether the page or its draft lost one.
 */
export async function forgetStories(
  run: TransactionQuery,
  shopId: string,
  isTheirs: (writer: string | undefined) => boolean,
): Promise<boolean> {
  let lost = false;
  const rows = await run<{ id: string; live: boolean; doc: object; storyBy: TextWriters; authorId: string | null }>(
    `SELECT id, status <> 'archived' AS live, doc, story_by AS "storyBy", author_id AS "authorId" FROM shop_page_versions WHERE shop_id = $1`,
    [shopId],
  );
  for (const row of rows) {
    const writers = storyWriters(row);
    const texts = storyTexts(row.doc);
    const theirs = storiesOf(row.doc).filter((section) =>
      Object.keys(section.settings.body ?? {}).some((language) => {
        const name = textName(section, language);
        return Boolean(texts[name]) && isTheirs(writers[name]);
      }),
    );
    if (theirs.length > 0) {
      for (const section of theirs) {
        section.settings.body = {};
      }
      const left = writersAfter([{ texts, by: writers }], storyTexts(row.doc), null);
      await run("UPDATE shop_page_versions SET doc = $2, story_by = $3 WHERE id = $1", [
        row.id,
        JSON.stringify(row.doc),
        JSON.stringify(left),
      ]);
      lost ||= row.live;
    }
  }
  return lost;
}

/** Saves the draft (one per shop: a second save replaces it). The document is validated first. */
export async function saveShopPageDraft(
  db: Db,
  shopId: string,
  input: unknown,
  authorId: string | null,
): Promise<{ version: number }> {
  const page = readShopPage(input);
  return db.transaction(async (tx) => {
    await lockPage(tx, shopId);
    const existing = await documentOf(tx as unknown as Db, shopId, "draft");
    // The composer saves by itself: a letter typed then undone is a changed draft, then the published text again, which keeps its writer.
    const before = [existing, await documentOf(tx as unknown as Db, shopId, "published")].flatMap((row) =>
      row ? [{ texts: storyTexts(row.doc), by: storyWriters(row) }] : [],
    );
    const storyBy = writersAfter(before, storyTexts(page), authorId);
    if (existing) {
      await tx
        .update(shopPageVersions)
        .set({ doc: page, schema: page.schema, authorId, storyBy, createdAt: sql`now()` })
        .where(eq(shopPageVersions.id, existing.id));
      return { version: existing.version };
    }
    const version = (await maxVersion(tx as unknown as Db, shopId)) + 1;
    await tx
      .insert(shopPageVersions)
      .values({ shopId, version, status: "draft", schema: page.schema, doc: page, authorId, storyBy });
    return { version };
  });
}

/** Makes the draft the page: the published one is archived, the draft becomes the published one (a fresh number), the archive is bounded. 409 without a draft. */
export async function publishShopPageDraft(
  db: Db,
  shopId: string,
  authorId: string | null,
): Promise<{ version: number }> {
  return db.transaction(async (tx) => {
    await lockPage(tx, shopId);
    const draft = await documentOf(tx as unknown as Db, shopId, "draft");
    if (!draft) throw new ShopError("AK_SHOP_PAGE_NO_DRAFT");
    readShopPage(draft.doc);
    await tx
      .update(shopPageVersions)
      .set({ status: "archived" })
      .where(and(eq(shopPageVersions.shopId, shopId), eq(shopPageVersions.status, "published")));
    const version = (await maxVersion(tx as unknown as Db, shopId)) + 1;
    await tx
      .update(shopPageVersions)
      .set({ status: "published", version, authorId, storyBy: storyWriters(draft), publishedAt: sql`now()` })
      .where(eq(shopPageVersions.id, draft.id));
    await pruneArchive(tx as unknown as Db, shopId);
    return { version };
  });
}

/** Puts an archived version back as a NEW published version (history is never rewritten). 404 for a version that is not this shop's archive. */
export async function rollbackShopPage(
  db: Db,
  shopId: string,
  version: number,
  authorId: string | null,
  options: { keepDraft?: boolean } = {},
): Promise<{ version: number; draftReset: boolean }> {
  return db.transaction(async (tx) => {
    await lockPage(tx, shopId);
    const [target] = await tx
      .select()
      .from(shopPageVersions)
      .where(
        and(
          eq(shopPageVersions.shopId, shopId),
          eq(shopPageVersions.version, version),
          eq(shopPageVersions.status, "archived"),
        ),
      );
    if (!target) throw new ShopError("AK_NOT_FOUND");
    const page = readShopPage(target.doc);
    const next = (await maxVersion(tx as unknown as Db, shopId)) + 1;
    await tx
      .update(shopPageVersions)
      .set({ status: "archived" })
      .where(and(eq(shopPageVersions.shopId, shopId), eq(shopPageVersions.status, "published")));
    await tx.insert(shopPageVersions).values({
      shopId,
      version: next,
      status: "published",
      schema: page.schema,
      doc: page,
      authorId,
      storyBy: storyWriters(target),
      publishedAt: sql`now()`,
    });
    await pruneArchive(tx as unknown as Db, shopId);
    // The draft is what the owner was editing BEFORE the restore: unless asked to keep it, it goes, so the composer shows the restored page.
    const draftReset = options.keepDraft
      ? false
      : (
          await tx
            .delete(shopPageVersions)
            .where(and(eq(shopPageVersions.shopId, shopId), eq(shopPageVersions.status, "draft")))
            .returning({ id: shopPageVersions.id })
        ).length > 0;
    return { version: next, draftReset };
  });
}

/** Throws the draft away: the composer then shows the published page again. Nothing to discard is not an error (`discarded: false`). */
export async function discardShopPageDraft(db: Db, shopId: string): Promise<{ discarded: boolean }> {
  return db.transaction(async (tx) => {
    await lockPage(tx, shopId);
    const gone = await tx
      .delete(shopPageVersions)
      .where(and(eq(shopPageVersions.shopId, shopId), eq(shopPageVersions.status, "draft")))
      .returning({ id: shopPageVersions.id });
    return { discarded: gone.length > 0 };
  });
}

async function pruneArchive(db: Db, shopId: string): Promise<void> {
  const old = await db
    .select({ id: shopPageVersions.id })
    .from(shopPageVersions)
    .where(and(eq(shopPageVersions.shopId, shopId), eq(shopPageVersions.status, "archived")))
    .orderBy(desc(shopPageVersions.version))
    .offset(SHOP_PAGE_ARCHIVE_KEEP);
  if (old.length)
    await db.delete(shopPageVersions).where(
      inArray(
        shopPageVersions.id,
        old.map((r) => r.id),
      ),
    );
}

/** The shop's versions, newest first (the history the composer lists). */
export async function shopPageVersionsOf(db: Db, shopId: string): Promise<ShopPageVersionRow[]> {
  return db
    .select(listColumns)
    .from(shopPageVersions)
    .where(eq(shopPageVersions.shopId, shopId))
    .orderBy(desc(shopPageVersions.version));
}

/** The paper under the page, set by the template the owner applied (folioviv#305), or null (the look's own). */
export async function shopPaperOf(db: Db, shopId: string): Promise<FramePaper | null> {
  const [row] = await db.select({ paper: shopPage.paper }).from(shopPage).where(eq(shopPage.shopId, shopId));
  return row?.paper ?? null;
}

/** The accent the owner chose within the look, or null (the look's own). */
export async function shopAccentOf(db: Db, shopId: string): Promise<string | null> {
  const [row] = await db.select({ accent: shopPage.accent }).from(shopPage).where(eq(shopPage.shopId, shopId));
  return row?.accent ?? null;
}

/** Stores the accent (the caller checked it against the look's tested accents); creates the shop's page row when it has none. */
export async function setShopAccent(db: Db, shopId: string, accent: string | null): Promise<void> {
  await db
    .insert(shopPage)
    .values({ shopId, accent })
    .onConflictDoUpdate({ target: shopPage.shopId, set: { accent, updatedAt: sql`now()` } });
}

/** Holds a shop's page until the transaction ends: its versions and its wall are written one at a time. */
export async function lockPage(tx: Pick<Db, "execute">, shopId: string): Promise<void> {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended('shop_page:' || ${shopId}, 0))`);
}

/** The same lock on several pages, always in the same order, for a transaction of its own SQL. */
export async function lockPages(run: TransactionQuery, shopIds: readonly string[]): Promise<void> {
  for (const shopId of [...shopIds].sort((a, b) => (a < b ? -1 : 1))) {
    await run("SELECT pg_advisory_xact_lock(hashtextextended('shop_page:' || $1, 0))", [shopId]);
  }
}
