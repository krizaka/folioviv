import { timingSafeEqual } from "node:crypto";

/**
 * The service credential of the proxy's loopback calls to `/api/internal/*`: a random token made once per process and kept on `globalThis`
 * (the proxy and the route handlers are separate bundles of one process). It leaves no secret in env and no copy in the repo.
 */
export const INTERNAL_CALL_HEADER = "x-folioviv-internal";
const SHARED = Symbol.for("folioviv.internal-call-token");

export function internalCallToken(): string {
  const holder = globalThis as unknown as Record<symbol, string | undefined>;
  holder[SHARED] ??= crypto.randomUUID() + crypto.randomUUID();
  return holder[SHARED];
}

/** True only when the request carries this process's token (constant-time comparison). */
export function isInternalCall(headers: Headers): boolean {
  const given = Buffer.from(headers.get(INTERNAL_CALL_HEADER) ?? "");
  const expected = Buffer.from(internalCallToken());
  return given.length === expected.length && timingSafeEqual(given, expected);
}
