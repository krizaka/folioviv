import { lookup } from "node:dns/promises";
import { request as httpsRequest } from "node:https";
import net from "node:net";

import { ownersOfShop } from "@folioviv/db";
import { createWebhooks, endpointUrlProblem, type Send, WEBHOOK_CODE, WebhookError } from "@krizaka/webhooks";

import { db, query } from "./db";
import { refuse } from "./http";
import { appSettings } from "./settings";

/** The events Folioviv tells an owner's systems about (#178): a new booking, an invoice paid in full. */
export const WEBHOOK_EVENTS = ["booking.created", "invoice.paid"] as const;

/** The pace of retries: after the 1st failure 30 s, then 5 min, 30 min, 2 h, 12 h; six tries in all. */
// @fixed: the retry schedule of a webhook, in seconds — the contract with the receivers (documented), not a business parameter
const BACKOFF_SECONDS = [30, 300, 1800, 7200, 43_200];
// @fixed: tries before a delivery is given up
const MAX_ATTEMPTS = 6;
// @fixed: how long a receiver may take to answer, in milliseconds
const SEND_TIMEOUT_MS = 10_000;

export const webhooks = (sealer?: { seal: (plain: string) => string; open: (sealed: string) => string }) =>
  createWebhooks({
    query: async (sql, params) => query(sql, params as unknown[]) as never,
    rules: { events: WEBHOOK_EVENTS, maxAttempts: MAX_ATTEMPTS, backoffSeconds: BACKOFF_SECONDS },
    secrets: sealer,
  });

type Resolved = { address: string; family: number };
type Target = { url: string; address: string; family: number; body: string; headers: Record<string, string> };

/** The HTTP call of a delivery: no redirect followed, a short timeout, and the connection goes to the very address that was checked (one resolution: no DNS rebinding). */
export const createSendWebhook =
  (deps: {
    lookup: (host: string) => Promise<Resolved[]>;
    post: (target: Target) => Promise<{ status: number }>;
  }): Send =>
  async ({ url, body, headers }) => {
    const host = new URL(url).hostname.replace(/^\[|\]$/g, "");
    const resolved = await deps.lookup(host);
    for (const { address } of resolved) {
      const authority = address.includes(":") ? `[${address}]` : address;
      if (endpointUrlProblem(`https://${authority}/`)) throw new Error("the address resolves to a private network");
    }
    const first = resolved[0];
    if (!first) throw new Error("the name does not resolve");
    return deps.post({ url, address: first.address, family: first.family, body, headers });
  };

/** POSTs to the checked address; the name stays in the URL for the Host header and the certificate, no redirect is followed. */
const postPinned = (target: Target): Promise<{ status: number }> =>
  new Promise((resolve, reject) => {
    const { hostname, port, pathname, search } = new URL(target.url);
    const req = httpsRequest(
      {
        host: hostname.replace(/^\[|\]$/g, ""),
        port: port || 443,
        path: `${pathname}${search}`,
        method: "POST",
        headers: target.headers,
        servername: net.isIP(hostname) ? undefined : hostname,
        lookup: (_name, _options, done) => done(null, target.address, target.family),
        signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
      },
      (res) => {
        res.resume();
        resolve({ status: res.statusCode ?? 0 });
      },
    );
    req.on("error", reject);
    req.end(target.body);
  });

export const sendWebhook: Send = createSendWebhook({
  lookup: async (host) => (await lookup(host, { all: true })).map(({ address, family }) => ({ address, family })),
  post: postPinned,
});

/** Quota and switch for an owner: the global switch is on, and the endpoints they hold are below the limit. */
export async function webhookQuota(ownerId: string): Promise<number> {
  const s = appSettings();
  if (!(await s.get("features.webhooks", { userId: ownerId })))
    throw refuse(403, "FEATURE_OFF", "This feature is switched off", { feature: "webhooks" });
  return s.get("limits.webhookEndpoints", { userId: ownerId });
}

/** What the API answers for a refusal of the package. */
export const webhookRefusal = (error: unknown) => {
  if (!(error instanceof WebhookError)) return null;
  const status =
    ({ [WEBHOOK_CODE.notFound]: 404, [WEBHOOK_CODE.limit]: 409 } as Record<string, number>)[error.code] ?? 400;
  return refuse(status, error.code, error.message);
};

interface ShopEvent {
  id: string;
  type: (typeof WEBHOOK_EVENTS)[number];
  payload: unknown;
}

/** Tells the systems of every owner of the shop an event happened. A failure here undoes nothing of what already happened, and one owner's failure stops no other. */
export async function emitShopWebhook(shopId: string, event: ShopEvent, now: Date): Promise<void> {
  const emit = async (ownerId: string) => {
    if (await appSettings().get("features.webhooks", { userId: ownerId })) {
      await webhooks().emit(ownerId, event, now);
    }
  };
  const notQueued = (error: unknown) => console.error(`webhooks: ${event.type} not queued`, error);
  const owners = await ownersOfShop(db(), shopId).catch((error: unknown) => {
    notQueued(error);
    return [];
  });
  await Promise.all(owners.map((ownerId) => emit(ownerId).catch(notQueued)));
}
