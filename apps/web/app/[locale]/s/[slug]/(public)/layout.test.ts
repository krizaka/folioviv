import { describe, expect, it, vi } from "vitest";

const shops = vi.hoisted(() => ({ published: new Set<string>(), former: new Map<string, string>() }));
vi.mock("@/lib/shop-page", () => ({
  loadPublicShop: async (slug: string) =>
    shops.published.has(slug)
      ? { shop: { name: slug }, languages: { enabled: ["fr", "en"], source: "fr" }, windows: [], services: [] }
      : null,
  movedShopPath: async (locale: string, slug: string) =>
    shops.former.has(slug) ? `/${locale}/s/${shops.former.get(slug)}` : null,
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

// The page's other parts (database, components) are not what the metadata reads.
vi.mock("@/lib/db", () => ({ db: () => ({}) }));
vi.mock("@/lib/settings", () => ({ appSettings: () => ({}), shopPaperShown: vi.fn(), shopSectionFeatures: vi.fn() }));
vi.mock("@/lib/community", () => ({ reviewRules: vi.fn() }));
vi.mock("@/lib/storefront", () => ({ buildStorefront: () => ({ tagline: "Toilettage doux", area: null }) }));
vi.mock("@/components/shop/ShopBar", () => ({}));
vi.mock("@/components/shop/ShopPageView", () => ({}));
vi.mock("@/components/shop/StorefrontLive", () => ({}));
vi.mock("@/components/SiteFooter", () => ({}));

import ShopLayout from "./layout";
import { generateMetadata } from "./page";

const render = (slug: string) => ShopLayout({ children: "the page", params: Promise.resolve({ locale: "fr", slug }) });

describe("a shop's public address answers 404 with the status 404 (the audit found 200 on a shop that does not exist)", () => {
  it("is not found before anything streams when the address is neither a published shop nor a former one", async () => {
    await expect(render("boutique-inexistante")).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("lets a published shop's page through", async () => {
    shops.published.add("cedre-ciseaux");
    await expect(render("cedre-ciseaux")).resolves.toBe("the page");
  });

  it("lets a former address through: the page itself moves it (308) with the rest of the path", async () => {
    shops.former.set("ancienne-adresse", "cedre-ciseaux");
    await expect(render("ancienne-adresse")).resolves.toBe("the page");
  });
});

describe("the metadata of a shop's page points the shared link to the shop's own picture (krizaka-internal#8250)", () => {
  const metadata = (locale: string, slug: string) => generateMetadata({ params: Promise.resolve({ locale, slug }) });

  it("gives openGraph.images and twitter.images the route's address on the shop's own origin", async () => {
    vi.stubEnv("APP_PUBLIC_URL", "https://www.folioviv.com");
    vi.stubEnv("APP_SHOP_DOMAIN", "folioviv.com");
    shops.published.add("pattes-saint-henri");
    const m = await metadata("fr", "pattes-saint-henri");
    const picture = "https://pattes-saint-henri.folioviv.com/fr/s/pattes-saint-henri/og.png";
    expect(m.openGraph?.images).toEqual([{ url: picture, width: 1200, height: 630, alt: "pattes-saint-henri" }]);
    expect(m.twitter?.images).toEqual([picture]);
    expect(m.twitter).toMatchObject({ card: "summary_large_image" });
  });

  it("keeps the page out of search engines: this is about shared links", async () => {
    shops.published.add("pattes-saint-henri");
    expect((await metadata("fr", "pattes-saint-henri")).robots).toEqual({ index: false, follow: false });
  });
});
