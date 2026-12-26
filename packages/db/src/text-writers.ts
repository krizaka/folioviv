/**
 * Who last wrote each text a shop's page shows about a person: the text's name → the account (`shops.owner_details_by`,
 * `shop_page_versions.story_by`). When that account is deleted, its texts go with it (Law 25), whether it still owns the shop or not.
 */
export type TextWriters = Record<string, string>;
export type Texts = Readonly<Record<string, string | null | undefined>>;

/** Texts as they were saved, and who wrote each. */
export type Written = Readonly<{ texts: Texts; by: TextWriters }>;

/**
 * The writers after a save by `accountId`, over what was saved `before`, the latest first: a text that is in one of them as it is now keeps
 * its writer there (or stays with none), any other is theirs, an empty one has none. A seed writes for no account: what it changes has no writer.
 */
export function writersAfter(before: readonly Written[], after: Texts, accountId: string | null): TextWriters {
  const writers: TextWriters = {};
  for (const [name, text] of Object.entries(after)) {
    const kept = before.find((saved) => saved.texts[name] === text);
    const writer = kept ? kept.by[name] : accountId;
    if (text && writer) {
      writers[name] = writer;
    }
  }
  return writers;
}
