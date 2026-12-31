import { and, asc, eq, exists, type SQL, sql } from "drizzle-orm";

import type { Db } from "./client";
import type { RolesSql } from "./roles";
import { accounts, memberships, shops } from "./schema";
import { forgetSignatures, recordSigner } from "./shop-community";
import { forgetStories, lockPages } from "./shop-page-versions";
import type { TextWriters } from "./text-writers";
import type { TransactionQuery } from "./transaction";

/**
 * Who owns a shop: its `owner` members (`memberships`). `shops.owner_id` names ONE of them, the account the page's publication
 * and the shop's tags and collection go by (`isPublicShop`, `ownerOfShop`): it starts as the account that created the shop and, when that account stops
 * being an owner, it moves to one who stays. This file is the one place where it moves (krizaka-internal#8265).
 */

/** Who did it, for the audit line. */
export interface OwnerChange {
  actorId: string | null;
  actorLabel: string;
}

export interface OwnedShop {
  accountId: string;
  id: string;
  name: string;
  legalName: string;
  kind: string;
  registrant: boolean;
  createdAt: Date;
}

/** The condition « this account is an owner of the shop », for a query that has `shops` in scope: what an owner does goes by it, never by `owner_id`. */
export const isOwnedBy = (accountId: string) =>
  exists(
    sql`(SELECT 1 FROM ${memberships} WHERE ${and(
      eq(memberships.scopeId, shops.id),
      eq(memberships.accountId, accountId),
      eq(memberships.role, "owner"),
    )})`,
  );

/** The order of an account's shops: the one it chose to open on, else the default of those that go by it, else the oldest. */
export const opensOnFirst = (accountId: string): SQL[] => [
  sql`(${shops.id} = (SELECT ${accounts.defaultShopId} FROM ${accounts} WHERE ${accounts.id} = ${accountId})) DESC NULLS LAST`,
  sql`(${shops.ownerId} = ${accountId} AND ${shops.isDefault}) DESC NULLS LAST`,
  asc(shops.createdAt),
  asc(shops.id),
];

/** The active accounts that own a shop: whose webhooks its events go to (a suspended account hears nothing). */
export async function ownersOfShop(db: Db, shopId: string): Promise<string[]> {
  const rows = await db
    .select({ id: memberships.accountId })
    .from(memberships)
    .innerJoin(accounts, eq(accounts.id, memberships.accountId))
    .where(and(eq(memberships.scopeId, shopId), eq(memberships.role, "owner"), eq(accounts.status, "ACTIVE")))
    .orderBy(asc(memberships.createdAt), asc(memberships.accountId));
  return rows.map((row) => row.id);
}

/** The shops these accounts own today, the oldest first. */
export async function ownedShops(run: RolesSql, accountIds: readonly string[]): Promise<OwnedShop[]> {
  const rows = await run(
    `SELECT m.account_id AS "accountId", s.id, s.name, s.legal_name AS "legalName", s.kind, s.registrant, s.created_at AS "createdAt"
       FROM memberships m JOIN shops s ON s.id = m.scope_id
      WHERE m.role = 'owner' AND m.account_id = ANY($1) ORDER BY s.created_at, s.id`,
    [accountIds],
  );
  return rows as OwnedShop[];
}

/**
 * Locks the owner rows of the shops, then their pages, then the accounts they name, always in that order and each by id: the owner rows as
 * `setRole` and `remove` of `@krizaka/auth` do, so two owners who go at the same time are decided one after the other and never wait for each
 * other; the pages before the accounts, because a save of the page holds the page first.
 */
async function lockOwners(run: TransactionQuery, shopIds: readonly string[], leaving: string | null): Promise<void> {
  const members = await run<{ id: string }>(
    `SELECT account_id AS id FROM memberships WHERE scope_id = ANY($1) AND (role = 'owner' OR account_id = $2)
      ORDER BY scope_id, role <> 'owner', account_id FOR UPDATE`,
    [shopIds, leaving],
  );
  await lockPages(run, shopIds);
  await run(
    `SELECT id FROM accounts WHERE id = ANY($1) OR id = $2 OR id IN (SELECT owner_id FROM shops WHERE id = ANY($3)) ORDER BY id FOR UPDATE`,
    [members.map((member) => member.id), leaving, shopIds],
  );
}

/** A shop of the list whose `owner_id` names no owner of it, and the owner it goes to: one the public page accepts first, then the oldest. */
const TO_HAND_OVER = `SELECT * FROM (
  SELECT s.id, s.owner_id AS "from", (
    SELECT m.account_id FROM memberships m JOIN accounts a ON a.id = m.account_id
     WHERE m.scope_id = s.id AND m.role = 'owner'
     ORDER BY (a.status = 'ACTIVE' AND a.email_verified_at IS NOT NULL) DESC, m.created_at, m.account_id LIMIT 1) AS "to"
    FROM shops s
   WHERE s.id = ANY($1)
     AND NOT EXISTS (SELECT 1 FROM memberships o WHERE o.scope_id = s.id AND o.account_id = s.owner_id AND o.role = 'owner')
  ) stray WHERE "to" IS NOT NULL ORDER BY id`;

/** Gives one shop to its new account: in the collection that account opens on, and its default shop only when it has none. */
async function giveShop(run: TransactionQuery, shopId: string, to: string): Promise<void> {
  await run(
    `UPDATE shops SET owner_id = $2, collection_id = NULL,
            is_default = NOT EXISTS (SELECT 1 FROM shops d WHERE d.owner_id = $2 AND d.is_default AND d.id <> $1)
      WHERE id = $1`,
    [shopId, to],
  );
}

/** An account that keeps shops keeps a default one (the shop its app opens on). */
async function keepDefaultShop(run: TransactionQuery, accountId: string): Promise<void> {
  await run(
    `UPDATE shops SET is_default = true
      WHERE id = (SELECT id FROM shops WHERE owner_id = $1 ORDER BY created_at, id LIMIT 1)
        AND NOT EXISTS (SELECT 1 FROM shops WHERE owner_id = $1 AND is_default)`,
    [accountId],
  );
}

/** The texts about the person that no save recorded a writer of are those of the account the shop goes by: written down before it goes by another one. */
async function recordWriters(run: TransactionQuery, shopIds: readonly string[]): Promise<void> {
  await run(
    `UPDATE shops SET owner_details_by = jsonb_strip_nulls(jsonb_build_object('name', owner_id,
              'bioFr', CASE WHEN bio_fr <> '' THEN owner_id END, 'bioEn', CASE WHEN bio_en <> '' THEN owner_id END,
              'publicPhone', CASE WHEN public_phone <> '' THEN owner_id END,
              'publicEmail', CASE WHEN public_email <> '' THEN owner_id END)) || owner_details_by
      WHERE id = ANY($1)`,
    [shopIds],
  );
}

/**
 * Hands over the shops of the list whose `owner_id` no longer names one of their owners, each to an owner who remains, with an audit line.
 * A shop with no owner left stays as it is. To run in the transaction that takes the ownership away.
 */
export async function handOverShops(
  run: TransactionQuery,
  shopIds: readonly string[],
  by: OwnerChange,
): Promise<{ id: string; from: string | null; to: string }[]> {
  await lockOwners(run, shopIds, null);
  await recordWriters(run, shopIds);
  const moves = await run<{ id: string; from: string | null; to: string }>(TO_HAND_OVER, [shopIds]);
  for (const { id, from, to } of moves) {
    await giveShop(run, id, to);
    if (from) {
      await keepDefaultShop(run, from);
      await recordSigner(run, id, from);
    }
    await run(
      "INSERT INTO audit_log (actor_id, actor_label, action, target_id, detail) VALUES ($1, $2, 'shop.handed_over', $3, $4)",
      [by.actorId, by.actorLabel, id, JSON.stringify({ from, to })],
    );
  }
  return moves;
}

/** An account that is being deleted, and one shop whose page may speak of the person. */
interface Leaving {
  accountId: string;
  shopId: string;
  /** The shop went by them until now: all it says about its owner goes, whoever wrote it. */ handedOver: boolean;
  /** They were one of its owners until now. */ owner: boolean;
}

/**
 * Takes off a shop's page what describes a person whose account is being deleted (Law 25). A shop that went by them: the biography with its
 * translations, the phone, the e-mail, the name, the text of the « Story » sections and the signatures of the wall. Another shop: what they
 * were the last to write of these. The name becomes the shop's. A page left with no phone and no e-mail asks its owner for theirs.
 */
async function removeOwnerDetails(run: TransactionQuery, leaving: Leaving): Promise<void> {
  const { accountId, shopId, handedOver } = leaving;
  const [shop] = await run<{ by: TextWriters }>(
    `SELECT owner_details_by AS "by" FROM shops WHERE id = $1 FOR NO KEY UPDATE`,
    [shopId],
  );
  const theirs = (...texts: string[]) => handedOver || texts.some((text) => shop!.by[text] === accountId);
  const name = theirs("name");
  // One biography in two languages: a translation by someone else still tells the same person's story.
  const bio = theirs("bioFr", "bioEn");
  const [phone, email] = [theirs("publicPhone"), theirs("publicEmail")];
  if (name || bio || phone || email) {
    await run(
      `UPDATE shops SET bio_fr = CASE WHEN $2 THEN NULL ELSE bio_fr END, bio_en = CASE WHEN $2 THEN NULL ELSE bio_en END,
              public_phone = CASE WHEN $3 THEN NULL ELSE public_phone END, public_email = CASE WHEN $4 THEN NULL ELSE public_email END,
              owner_details_removed_at = CASE WHEN ($3 OR public_phone IS NULL) AND ($4 OR public_email IS NULL) THEN now() ELSE owner_details_removed_at END,
              owner_details_by = owner_details_by - $5::text[]
        WHERE id = $1`,
      [shopId, bio, phone, email, removedTexts({ name, bio, phone, email })],
    );
  }
  if (bio) {
    await run("DELETE FROM shop_translations WHERE shop_id = $1 AND kind = 'shop' AND field = 'bio'", [shopId]);
  }
  await run(
    `UPDATE staff SET name = (SELECT left(s.name, 80) FROM shops s WHERE s.id = $1)
      WHERE shop_id = $1 AND (($3 AND account_id = $2)
         OR ($4 AND id = (SELECT f.id FROM staff f WHERE f.shop_id = $1 AND f.active ORDER BY f.created_at, f.id LIMIT 1)))`,
    [shopId, accountId, leaving.owner, name],
  );
  // A text of the composed page or the wall with no writer on record is theirs when the page's name or biography was.
  const unsigned = name || bio;
  // At a hand-over they all go, whoever wrote them: an owner may have corrected a text that describes the person who left.
  const stories = await forgetStories(run, shopId, (w) => handedOver || (w ? w === accountId : unsigned));
  const signatures = await forgetSignatures(run, shopId, { accountId, everyone: handedOver, unsigned });
  if (stories || signatures) {
    await run("UPDATE shops SET owner_texts_removed = true WHERE id = $1 AND owner_details_removed_at IS NOT NULL", [
      shopId,
    ]);
  }
}

/** The entries of `shops.owner_details_by` that go with the texts taken off. */
const removedTexts = (gone: { name: boolean; bio: boolean; phone: boolean; email: boolean }): string[] => [
  ...(gone.name ? ["name"] : []),
  ...(gone.bio ? ["bioFr", "bioEn"] : []),
  ...(gone.phone ? ["publicPhone"] : []),
  ...(gone.email ? ["publicEmail"] : []),
];

/** The shops an account that leaves has something to do with: a member of them, the one they go by, or the writer of a text of their page. */
const CONCERNED = `SELECT scope_id AS id FROM memberships WHERE account_id = $1::uuid
  UNION SELECT id FROM shops WHERE owner_id = $1::uuid
      OR EXISTS (SELECT 1 FROM jsonb_each_text(owner_details_by) w WHERE w.value = $1::text)
  UNION SELECT shop_id FROM shop_page_versions WHERE author_id = $1::uuid
      OR EXISTS (SELECT 1 FROM jsonb_each_text(story_by) w WHERE w.value = $1::text)
  UNION SELECT shop_id FROM shop_wall_items WHERE signed_by = $1::uuid`;

/**
 * Takes an account that is about to be deleted out of its shops: each shop with another owner is handed over, and no page says anything
 * about the person any more, a shop they left earlier included. Answers the shops that still go by the account: it is their LAST owner, or
 * they have no owner member at all. The caller refuses, or deletes the account and leaves them unowned. Same transaction as the deletion.
 */
export async function releaseShops(
  run: TransactionQuery,
  accountId: string,
  by: OwnerChange,
): Promise<{ id: string; name: string }[]> {
  const shopIds = (await run<{ id: string }>(CONCERNED, [accountId])).map((shop) => shop.id);
  await lockOwners(run, shopIds, accountId);
  const left = await run<{ id: string }>(
    `DELETE FROM memberships m WHERE m.account_id = $1 AND m.role = 'owner'
        AND EXISTS (SELECT 1 FROM memberships o WHERE o.scope_id = m.scope_id AND o.role = 'owner' AND o.account_id <> $1)
      RETURNING m.scope_id AS id`,
    [accountId],
  );
  const owned = new Set(left.map((shop) => shop.id));
  const moves = await handOverShops(run, shopIds, by);
  const handedOver = new Set(moves.filter((move) => move.from === accountId).map((move) => move.id));
  for (const shopId of shopIds) {
    await removeOwnerDetails(run, {
      accountId,
      shopId,
      handedOver: handedOver.has(shopId),
      owner: owned.has(shopId) || handedOver.has(shopId),
    });
  }
  return run("SELECT id, name FROM shops WHERE owner_id = $1 ORDER BY created_at, id", [accountId]);
}

/** The shops already in the bad state: `strayed` can be handed over (an owner remains), `ownerless` have no owner member at all. */
export async function misownedShops(run: TransactionQuery): Promise<{ strayed: string[]; ownerless: string[] }> {
  const rows = await run<{ id: string; owned: boolean }>(
    `SELECT s.id, EXISTS (SELECT 1 FROM memberships m WHERE m.scope_id = s.id AND m.role = 'owner') AS owned
       FROM shops s
      WHERE NOT EXISTS (SELECT 1 FROM memberships o WHERE o.scope_id = s.id AND o.account_id = s.owner_id AND o.role = 'owner')
      ORDER BY s.id`,
  );
  return {
    strayed: rows.filter((shop) => shop.owned).map((shop) => shop.id),
    ownerless: rows.filter((shop) => !shop.owned).map((shop) => shop.id),
  };
}
