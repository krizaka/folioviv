import { beforeEach, describe, expect, it, vi } from "vitest";

const shops = vi.hoisted(() => ({
  published: new Map<string, { logoUrl: string | null; accent: string | null }>(),
}));

vi.mock("@/lib/shop-page", () => ({
  loadPublicShop: async (slug: string) =>
    shops.published.has(slug) ? { shop: { id: `id-${slug}`, name: "Pattes Saint-Henri" } } : null,
  loadPublishedPageData: async (id: string) => ({ accent: shops.published.get(id.replace("id-", ""))?.accent ?? null }),
}));
vi.mock("@/lib/storefront", () => ({
  buildStorefront: ({ page }: { page: { shop: { id: string } } }) => ({
    name: "Pattes Saint-Henri",
    tagline: "Toilettage doux, sur rendez-vous",
    area: "Saint-Henri, Montréal",
    logoUrl: shops.published.get(page.shop.id.replace("id-", ""))?.logoUrl ?? null,
  }),
}));

import { GET } from "./route";

const ask = (locale: string, slug: string) =>
  GET(new Request(`https://x.test/${locale}/s/${slug}/og.png`), { params: Promise.resolve({ locale, slug }) });

/** The PNG header: signature, then the IHDR chunk's width and height (big-endian). */
const sizeOf = (png: Uint8Array) => {
  const view = new DataView(png.buffer, png.byteOffset);
  return { signature: [...png.slice(0, 8)], width: view.getUint32(16), height: view.getUint32(20) };
};
const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

describe("a shop's share picture (/s/<slug>/og.png)", () => {
  beforeEach(() => {
    shops.published.clear();
    shops.published.set("pattes-saint-henri", { logoUrl: null, accent: "folioviv" });
  });

  it("answers a 1200 × 630 PNG under 200 kB with a cache header", async () => {
    const res = await ask("fr", "pattes-saint-henri");
    const png = new Uint8Array(await res.arrayBuffer());
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(res.headers.get("cache-control")).toMatch(/max-age=\d+/);
    expect(sizeOf(png)).toEqual({ signature: PNG_SIGNATURE, width: 1200, height: 630 });
    expect(png.byteLength).toBeLessThan(200_000);
  });

  it("is still drawn, with the initials, for a shop with no logo and no photo", async () => {
    shops.published.set("sans-logo", { logoUrl: null, accent: null });
    const res = await ask("en", "sans-logo");
    expect(res.status).toBe(200);
    expect(sizeOf(new Uint8Array(await res.arrayBuffer())).width).toBe(1200);
  });

  it("is still drawn when the logo cannot be read (the initials stand in)", async () => {
    shops.published.set("logo-casse", { logoUrl: "https://cdn.invalid/logo.webp", accent: "krizaka" });
    const res = await ask("fr", "logo-casse");
    expect(res.status).toBe(200);
  });

  it("answers 404 for a shop that is unpublished or unknown", async () => {
    const res = await ask("fr", "boutique-inexistante");
    expect(res.status).toBe(404);
  });
});
