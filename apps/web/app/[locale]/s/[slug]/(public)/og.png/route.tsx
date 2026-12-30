import { type BrandId, brands } from "@krizaka/tokens";
import { ImageResponse } from "next/og";

import { requestNow } from "@/app/request-now";
import { readEnv } from "@/lib/env";
import { asPageLocale, getDictionary, translator, uiLocaleOf } from "@/lib/i18n";
import { shopInitials } from "@/lib/seo";
import { loadPublicShop, loadPublishedPageData } from "@/lib/shop-page";
import { buildStorefront } from "@/lib/storefront";

export const dynamic = "force-dynamic";

const SIZE = { width: 1200, height: 630 } as const;
/** A shared link is fetched once by each messenger: an hour at the edge, five minutes in the browser. */
const CACHE_CONTROL = "public, max-age=300, s-maxage=3600";
// @fixed: a logo larger than this would push the picture past the 200 kB a messenger accepts.
const LOGO_MAX_BYTES = 100_000;
// @fixed: a slow logo host must not hold the picture; the initials stand in.
const LOGO_TIMEOUT_MS = 2_000;

/** The shop's accent in the light theme: the brand it names (`folioviv`, `folioviv:accent-2`), else Folioviv's own. */
function accentOf(accent: string | null): { fill: string; on: string } {
  const [id, variant] = (accent ?? "folioviv").split(":");
  const brand = brands[(id as BrandId) in brands ? (id as BrandId) : "folioviv"].light;
  return { fill: variant === "accent-2" ? brand.accent2 : brand.accent, on: brand.onAccent };
}

/** The shop's logo as a data address, only from our own media host and only a PNG or JPEG; anything else is the initials. */
async function logoDataUri(logoUrl: string | null): Promise<string | null> {
  const host = readEnv(process.env).MEDIA_CDN_HOSTNAME;
  if (!logoUrl || !host || new URL(logoUrl).hostname !== host) {
    return null;
  }
  try {
    const res = await fetch(logoUrl, { signal: AbortSignal.timeout(LOGO_TIMEOUT_MS) });
    const type = res.headers.get("content-type") ?? "";
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (!res.ok || !/^image\/(png|jpeg)$/.test(type) || bytes.byteLength > LOGO_MAX_BYTES) {
      return null;
    }
    return `data:${type};base64,${Buffer.from(bytes).toString("base64")}`;
  } catch {
    return null;
  }
}

type Card = {
  name: string;
  promise: string | null;
  area: string | null;
  logo: string | null;
  cta: string;
  product: string;
  accent: { fill: string; on: string };
};

/** The shop's logo when it has one we can draw, else its initials on its accent. */
function Mark({ name, logo, accent }: Readonly<Pick<Card, "name" | "logo" | "accent">>) {
  return logo ? (
    <div
      style={{
        width: 200,
        height: 200,
        backgroundImage: `url(${logo})`,
        backgroundSize: "contain",
        backgroundRepeat: "no-repeat",
        backgroundPosition: "center",
      }}
    />
  ) : (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        width: 200,
        height: 200,
        borderRadius: 24,
        background: accent.fill,
        color: accent.on,
        fontSize: 96,
        fontWeight: 700,
      }}
    >
      {shopInitials(name)}
    </div>
  );
}

function ShopCard({ name, promise, area, logo, cta, product, accent }: Readonly<Card>) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width: "100%",
        height: "100%",
        background: "#fbfaf6",
        padding: 72,
      }}
    >
      <div style={{ display: "flex", flex: 1, alignItems: "center", gap: 56 }}>
        <Mark name={name} logo={logo} accent={accent} />
        <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
          <div style={{ fontSize: 72, fontWeight: 700, color: "#1c1b18", lineHeight: 1.1 }}>{name}</div>
          {promise ? <div style={{ fontSize: 38, color: "#4a4842", marginTop: 20 }}>{promise}</div> : null}
          {area ? <div style={{ fontSize: 28, color: "#6b685f", marginTop: 16 }}>{area}</div> : null}
        </div>
      </div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div
          style={{
            display: "flex",
            padding: "18px 40px",
            borderRadius: 16,
            background: accent.fill,
            color: accent.on,
            fontSize: 36,
            fontWeight: 700,
          }}
        >
          {cta}
        </div>
        <div style={{ fontSize: 24, color: "#6b685f" }}>{product}</div>
      </div>
    </div>
  );
}

/** `/{locale}/s/{slug}/og.png`: the picture a shop's shared link shows, drawn from the same identity as its page (no photo: right for a shop with none). */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ locale: string; slug: string }> },
): Promise<Response> {
  const { locale, slug } = await params;
  const page = await loadPublicShop(slug);
  if (!page) {
    return new Response("Not found", { status: 404 });
  }
  const content = asPageLocale(locale);
  const ui = uiLocaleOf(content);
  const view = buildStorefront({ page, locale: ui, contentLocale: content, now: requestNow() });
  const [published, logo] = await Promise.all([loadPublishedPageData(page.shop.id), logoDataUri(view.logoUrl)]);
  return new ImageResponse(
    <ShopCard
      name={view.name}
      promise={view.tagline}
      area={view.area}
      logo={logo}
      cta={translator(ui)("console.shopPage.bookOnline")}
      product={getDictionary(ui).meta.siteName}
      accent={accentOf(published.accent)}
    />,
    { ...SIZE, headers: { "cache-control": CACHE_CONTROL } },
  );
}
