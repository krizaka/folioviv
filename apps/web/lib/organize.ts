import { organizeOver as over, shopOfOwner } from "@folioviv/db";

import { requireSession } from "./access";
import { db, query } from "./db";
import { handle, idParam, refuse } from "./http";

/** « organize » over the app's pool: a shop's name, description, avatar, tags and collection, and the owner's collections and tags. */
export const organize = () => over(async (sql, params) => query(sql, params as unknown[]));

/** The account whose tags and collections a shop is arranged with (`shops.owner_id`), asked by any owner of the shop. 404 for anyone else. */
export async function arrangedBy(accountId: string, shopId: string): Promise<string> {
  const shop = await shopOfOwner(db(), accountId, shopId);
  if (!shop) {
    throw refuse(404, "NOT_FOUND", "Not found");
  }
  return shop.ownerId ?? accountId;
}

/** The tags of the shops, each read from the account it goes by. */
export async function tagsByShop(shops: readonly { id: string; ownerId: string | null }[]) {
  const accounts = [...new Set(shops.flatMap((shop) => shop.ownerId ?? []))];
  const found = await Promise.all(
    accounts.map((account) => {
      const its = shops.filter((shop) => shop.ownerId === account).map((shop) => shop.id);
      return organize().tags.of(account, "shop", its);
    }),
  );
  return new Map(found.flatMap((tags) => [...tags]));
}

/** A route on one of the signed-in owner's items (`/…/[id]`): the owner, the id and « organize ». Anything the package refuses answers its stable code. */
export const onItem = (
  req: Request,
  params: Promise<{ id: string }>,
  run: (owner: string, id: string, o: ReturnType<typeof organize>) => Promise<unknown>,
) =>
  handle(async () => {
    const owner = (await requireSession(req)).account.id;
    return Response.json(await run(owner, idParam((await params).id), organize()));
  });
