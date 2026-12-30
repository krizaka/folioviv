import type { ShopPageFallback, UnreadableVersion } from "@folioviv/db";

/** The platform's log collector reads the process's standard error, one JSON line per event. */
const writeToStderr = (line: string) => process.stderr.write(`${line}\n`);

/**
 * One structured error when the public page was served from a fallback: the shop, the versions skipped and the paths that failed.
 * Never a word of the document. The platform's alerting reads the log line.
 */
export function logShopPageFallback(
  shopId: string,
  served: { fallback: ShopPageFallback; unreadable: readonly UnreadableVersion[] },
  log: (line: string) => void = writeToStderr,
): void {
  if (!served.fallback) {
    return;
  }
  log(
    JSON.stringify({
      event: "shop_page_fallback",
      shopId,
      fallback: served.fallback,
      unreadable: served.unreadable.map(({ version, paths }) => ({ version, paths })),
    }),
  );
}
