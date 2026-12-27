import { documentFromLegacy } from "@folioviv/core";
import { publicShop, publishShopPageDraft, saveShopPageDraft } from "@folioviv/db";
import { ThemeProvider } from "@krizaka/ui/theme";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import ShopPage from "@/app/[locale]/s/[slug]/(public)/page";
import { db, migrate, pool } from "@/lib/db";
import { seedDemoShopsAlone } from "@/lib/test-demo-shops";

vi.mock("next/headers", () => ({ cookies: async () => ({ has: () => false, get: () => undefined }) }));
vi.mock("next/navigation", async (actual) => ({
  ...(await actual<typeof import("next/navigation")>()),
  useRouter: () => ({ refresh: () => undefined }),
}));

/** The public page itself, as the server draws it, on a real PostgreSQL (CI's service; locally DATABASE_IT=1 DATABASE_URL=…). */
const enabled = process.env.DATABASE_IT === "1" && !!process.env.DATABASE_URL;

describe.runIf(enabled)("a shop's public page offers no other look (krizaka-internal#8241)", () => {
  beforeAll(async () => {
    vi.stubEnv("REALTIME_BUS", "memory");
    vi.stubEnv("APP_ENVIRONMENT", "dev");
    vi.stubEnv("APP_FIXED_NOW", "2026-11-18T15:00:00Z");
    await migrate();
    await seedDemoShopsAlone();
  });
  afterAll(async () => {
    vi.unstubAllEnvs();
    await pool().end();
  });

  const draw = async (slug: string, look?: string) =>
    renderToStaticMarkup(
      <ThemeProvider>
        {await ShopPage({
          params: Promise.resolve({ locale: "fr", slug }),
          // What Next hands over for `?look=…`, whether the page reads it or not.
          ...{ searchParams: Promise.resolve(look ? { look } : {}) },
        })}
      </ThemeProvider>,
    );

  it("draws no switch above the shop, and keeps the line that says it is a demo", async () => {
    const html = await draw("cedre-ciseaux");
    expect(html).toContain("Salon Cèdre &amp; Ciseaux");
    expect(html).not.toContain("data-demo-looks");
    expect(html).not.toContain("Voir autrement");
    // In the page's main landmark, before the shop: a reader who jumps to the content hears it first.
    const main = html.slice(html.indexOf('<main id="content"'));
    expect(main.indexOf("Boutique de démonstration.")).toBeGreaterThan(0);
    expect(main.indexOf("Boutique de démonstration.")).toBeLessThan(main.indexOf("<h1"));
  });

  it("ignores ?look=: the page is the same as without the parameter", async () => {
    const plain = await draw("cedre-ciseaux");
    expect(await draw("cedre-ciseaux", "editorial")).toBe(plain);
    expect(await draw("cedre-ciseaux", "gallery")).toBe(plain);
  });

  it("draws the page a shop saved, section for section, with or without the parameter", async () => {
    const shop = (await publicShop(db(), "ferland-conseil"))!.shop;
    const saved = documentFromLegacy({
      sections: ["hours", "trust", "services"].map((id) => ({ id, visible: true })),
      trade: "consulting",
    });
    await saveShopPageDraft(db(), shop.id, saved, null);
    await publishShopPageDraft(db(), shop.id, null);
    const html = await draw("ferland-conseil", "journal");
    expect(html.indexOf('id="s_hours"')).toBeGreaterThan(0);
    expect(html.indexOf('id="s_hours"')).toBeLessThan(html.indexOf('id="s_services"'));
  });
});
