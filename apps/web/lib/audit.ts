import type { TransactionQuery } from "@folioviv/db";

import { clientIp } from "./client-ip";
import { query } from "./db";

/** The append-only trail of what matters: sign-ins (and refusals), rule changes, administration. */
export async function audit(entry: {
  action: string;
  actorId: string | null;
  actorLabel: string;
  targetId?: string | null;
  detail?: Record<string, unknown>;
  headers?: Headers;
}) {
  try {
    await query(
      "INSERT INTO audit_log (actor_id, actor_label, action, target_id, detail, ip) VALUES ($1, $2, $3, $4, $5, $6)",
      [
        entry.actorId,
        entry.actorLabel,
        entry.action,
        entry.targetId ?? null,
        JSON.stringify(entry.detail ?? {}),
        entry.headers ? clientIp(entry.headers) : null,
      ],
    );
  } catch (error) {
    console.error(`audit: ${entry.action} not recorded`, error);
  }
}

/** What the trail calls an account that was deleted. */
export const DELETED_ACCOUNT = "deleted account";

/**
 * An account about to be deleted leaves the trail (Law 25): the facts and its id stay; its e-mail goes, as the author of a line and in the
 * detail of an invitation, and so does the address its lines came from.
 */
export async function forgetInAudit(run: TransactionQuery, accountId: string): Promise<void> {
  await run(
    `UPDATE audit_log l
        SET actor_label = $2, ip = NULL
       FROM accounts a WHERE a.id = $1 AND (l.actor_id = a.id OR lower(l.actor_label) = a.email)`,
    [accountId, DELETED_ACCOUNT],
  );
  await run(
    `UPDATE audit_log l SET detail = l.detail - 'email' FROM accounts a WHERE a.id = $1 AND lower(l.detail->>'email') = a.email`,
    [accountId],
  );
}
