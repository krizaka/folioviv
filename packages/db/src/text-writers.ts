/**
 * Who last wrote each text a shop's page shows about a person: the text's name → the account (`shops.owner_details_by`,
 * `shop_page_versions.story_by`). When that account is deleted, its texts go with it (Law 25), whether it still owns the shop or not.
 */
export type TextWriters = Record<string, string>;
export type Texts = Readonly<Record<string, string | null | undefined>>;

/**
 * The writers after a save by `accountId`: a text that changed is theirs, one sent again as it was keeps its writer (or stays with none), an
 * empty one has none. A seed writes for no account: what it changes has no writer.
 */
export function writersAfter(
  before: Readonly<{ texts: Texts; by: TextWriters }>,
  after: Texts,
  accountId: string | null,
): TextWriters {
  const writers: TextWriters = {};
  for (const [name, text] of Object.entries(after)) {
    const writer = text === before.texts[name] ? before.by[name] : accountId;
    if (text && writer) {
      writers[name] = writer;
    }
  }
  return writers;
}
