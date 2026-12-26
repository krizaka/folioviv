import { z } from "zod";

import { accounts, deleteAccount } from "@/app/accounts";
import { accountAct } from "@/lib/account-access";
import { readJson } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Deletes the account after the password: what goes, what stays and in which order is `deleteOwnAccount`. */
export const POST = (req: Request) =>
  accountAct(req, "account-delete", async (s) => {
    const { password } = await readJson(req, z.object({ password: z.string().max(256) }));
    await accounts().confirmPassword(s.account.id, password);
    await deleteAccount(s.account.id);
    return { ok: true };
  });
