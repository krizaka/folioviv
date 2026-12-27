import crypto from "node:crypto";

import { handOverShops, type OwnerChange, shopRolesOver, type TransactionQuery } from "@folioviv/db";
import { RolesError } from "@krizaka/auth";

import { query, transaction } from "./db";
import { refuse } from "./http";

/** A token is kept as its plain SHA-256: it is 256 bits of randomness, a keyed hash adds nothing. */
const inviteHash = (token: string) => crypto.createHash("sha256").update(token).digest("hex");

/** The shop's roles over the app's pool: members, invitations, who may hand which role. */
export const team = () =>
  shopRolesOver({ query: async (sql, params) => query(sql, params as unknown[]), transaction }, inviteHash);

type TeamChange = Pick<ReturnType<typeof team>, "remove" | "setRole">;

/**
 * Runs a change that may take the ownership of a shop away (a member leaves, is removed or changes role), then, in the same transaction,
 * hands the shop to an owner who remains when `shops.owner_id` still names the one who is not an owner any more.
 */
export const changeOwners = (shopId: string, by: OwnerChange, change: (team: TeamChange) => Promise<void>) =>
  teamAct(() =>
    transaction(async (run: TransactionQuery) => {
      await change(
        shopRolesOver({ query: async (sql, params) => run(sql, params), transaction: (work) => work(run) }, inviteHash),
      );
      await handOverShops(run, [shopId], by);
    }),
  );

/** Runs a team action; a refusal of the roles block is its stable `{ code }` answer. */
export async function teamAct<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof RolesError) throw refuse(error.status, error.code, error.message);
    throw error;
  }
}
