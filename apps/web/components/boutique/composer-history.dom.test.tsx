// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@krizaka/query";
import { act } from "react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ShopComposerPanel, type ShopComposerPanelProps } from "./ShopComposerPanel";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("@/lib/i18n-client", () => ({
  useI18n: () => ({ messages: { console: { composer: {} } }, locale: "fr" }),
  useSay: () => ({ say: (key: string, vars?: { n?: number }) => (vars?.n === undefined ? key : `${key} ${vars.n}`) }),
}));
vi.mock("@/components/app/ShopSession", () => ({ useShopRoutes: () => ({ api: (path: string) => path }) }));
vi.mock("@krizaka/ui/shop-composer", () => ({ ShopComposer: () => <div data-testid="composer" /> }));
vi.mock("@krizaka/ui/shop", () => ({ postToPreview: () => undefined }));

const PAGE = { preset: { id: "look", version: 1 } } as unknown as ShopComposerPanelProps["draft"];
const props = (): ShopComposerPanelProps => ({
  draft: PAGE,
  published: PAGE,
  accent: null,
  accents: {},
  presets: [],
  previewUrl: "/fr/preview/s-1",
  // 03:30 UTC on the 2nd is still the 1st at 22:30 in Montréal, and already the 2nd in Paris.
  versions: [{ version: 1, status: "draft", createdAt: "2026-11-02T03:30:00.000Z" }],
  canWrite: true,
  timeZone: "America/Toronto",
});
const tree = () => (
  <QueryClientProvider client={new QueryClient()}>
    <ShopComposerPanel {...props()} />
  </QueryClientProvider>
);

const zone = process.env.TZ;
let root: Root | undefined;
let host: HTMLElement | undefined;
afterEach(async () => {
  process.env.TZ = zone;
  await act(async () => root?.unmount());
  host?.remove();
  root = undefined;
  host = undefined;
});

/** The server in one zone, the browser in another: the page the server wrote, then the browser takes it over. */
async function hydrateIn(serverZone: string, browserZone: string) {
  process.env.TZ = serverZone;
  host = document.body.appendChild(document.createElement("div"));
  host.innerHTML = renderToString(tree());
  const written = host.querySelector("time")?.textContent;
  host.querySelector("details")?.setAttribute("open", "");
  process.env.TZ = browserZone;
  const recoverable: unknown[] = [];
  await act(async () => {
    root = hydrateRoot(host!, tree(), { onRecoverableError: (e) => recoverable.push(e) });
  });
  return { written, recoverable, shown: host.querySelector("time")?.textContent };
}

describe("the history of the shop composer (krizaka-internal#8545)", () => {
  it("writes the dates in the shop's time zone", async () => {
    const utc = await hydrateIn("UTC", "Europe/Paris");
    expect(utc.written).toContain("1 nov. 2026");
    expect(utc.shown).toBe(utc.written);
    expect(utc.shown).toMatch(/22\s?h\s?30/);
  });

  it("keeps the history open when the page takes over", async () => {
    const { recoverable } = await hydrateIn("UTC", "America/Vancouver");
    expect(recoverable).toEqual([]);
    expect(host?.querySelector("details")?.hasAttribute("open")).toBe(true);
  });
});
