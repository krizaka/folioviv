import { localDay } from "@folioviv/core";
import { teamDay } from "@folioviv/db";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { requestNow } from "@/app/request-now";
import { ShopBar } from "@/components/shop/ShopBar";
import { ShopPageView } from "@/components/shop/ShopPageView";
import { StorefrontLive } from "@/components/shop/StorefrontLive";
import { SiteFooter } from "@/components/SiteFooter";
import { nextFreeTimeOf } from "@/lib/closing-call-read";
import { reviewRules } from "@/lib/community";
import { buildCommunity } from "@/lib/community-view";
import { jsonLdHtml } from "@/lib/csp";
import { db } from "@/lib/db";
import { proposedDefaults } from "@/lib/default-media-settings";
import { asLocale, asPageLocale, getDictionary, uiLocaleOf } from "@/lib/i18n";
import { shopImageUrl, shopJsonLd } from "@/lib/seo";
import { isOnQuote } from "@/lib/service-price";
import { appSettings, shopPaperShown, shopSectionFeatures } from "@/lib/settings";
import { appOriginOf, shopDomain, shopOriginOf, shopPageUrl } from "@/lib/shop-domain";
import { loadPublicShop, loadPublicShopOrMove, loadPublishedPageData } from "@/lib/shop-page";
import { logShopPageFallback } from "@/lib/shop-page-fallback";
import { buildStorefront } from "@/lib/storefront";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale, slug } = await params;
  const page = await loadPublicShop(slug);
  const l = asLocale(locale);
  const content = asPageLocale(locale);
  const tagline = page
    ? buildStorefront({ page, locale: uiLocaleOf(content), contentLocale: content, now: requestNow() }).tagline
    : null;
  // Each language the owner offers is an alternate of the others (the page itself stays out of search engines for now).
  const languages = page
    ? Object.fromEntries(page.languages.enabled.map((x) => [x, shopPageUrl(slug, x, process.env)]))
    : undefined;
  const title = page?.shop.name ?? getDictionary(l).console.shopPage.notFound;
  // The shared link shows the shop's own picture, on the shop's own origin (the page itself stays out of search engines for now).
  const images = page ? [shopImageUrl(shopOriginOf(slug, process.env), slug, content)] : [];
  return {
    title,
    description: tagline ?? undefined,
    alternates: languages ? { canonical: shopPageUrl(slug, content, process.env), languages } : undefined,
    openGraph: page
      ? {
          type: "website",
          title,
          description: tagline ?? undefined,
          images: images.map((url) => ({ url, width: 1200, height: 630, alt: title })),
        }
      : undefined,
    twitter: page ? { card: "summary_large_image", title, description: tagline ?? undefined, images } : undefined,
    robots: { index: false, follow: false },
  };
}

type StructuredInput = {
  page: NonNullable<Awaited<ReturnType<typeof loadPublicShop>>>;
  view: ReturnType<typeof buildStorefront>;
  slug: string;
  content: ReturnType<typeof asPageLocale>;
  locale: ReturnType<typeof uiLocaleOf>;
  reviews: { score: number; count: number } | null;
};

/** The page's `LocalBusiness`: only what the page shows — the score only when the page shows it (the administrator's review rules), a price only when it lists one. */
function structuredDataOf({ page, view, slug, content, locale, reviews }: StructuredInput) {
  return shopJsonLd({
    name: view.name,
    url: new URL(shopPageUrl(slug, content, process.env), appOriginOf(process.env)).toString(),
    description: view.tagline,
    area: view.area,
    windows: page.windows,
    pricesCents: page.services.filter((s) => s.priceCents > 0 && !isOnQuote(s)).map((s) => s.priceCents),
    rating: reviews ? { value: reviews.score, count: reviews.count } : null,
    locale,
  });
}

/** A shop's public page: the cover, the services as cards, the next free times (the real availability), the hours, the areas on a map, who you will meet, the way in. */
export default async function ShopPage({ params }: Readonly<{ params: Promise<{ locale: string; slug: string }> }>) {
  const { locale: raw, slug } = await params;
  const content = asPageLocale(raw);
  const locale = uiLocaleOf(content);
  const page = await loadPublicShopOrMove(content, slug);
  if (!page) notFound();
  // A language the owner has not turned on is the source language (the address of a language that is off never 404s, never shows a half page).
  if (!page.languages.enabled.includes(content)) redirect(`/${page.languages.source}/s/${slug}`);
  const now = requestNow();
  const offOrigin = shopDomain(process.env) !== null;
  const live = await appSettings().get("realtime.storefront.enabled");
  // Who is here today, computed on the server from bare time ranges: the page receives a state per first name, nothing else.
  const [team, enabledUpcomingSections, rules, published, nextTime] = await Promise.all([
    teamDay(db(), page.shop.id, now),
    shopSectionFeatures(),
    reviewRules(),
    loadPublishedPageData(page.shop.id),
    nextFreeTimeOf({ page, locale, now }),
  ]);
  const { community, document } = published;
  logShopPageFallback(page.shop.id, document);
  const accent = published.accent ?? undefined;
  const paper = await shopPaperShown(published.paper, published.owner);
  const placed = buildCommunity({
    community,
    locale,
    today: localDay(now, page.shop.timezone),
    rules,
    enabled: enabledUpcomingSections,
  });
  const view = buildStorefront({
    page,
    locale,
    contentLocale: content,
    now,
    teamDay: team,
    enabledUpcomingSections,
    community: placed,
    defaults: await proposedDefaults(page),
    nextTime,
  });
  const structured = structuredDataOf({ page, view, slug, content, locale, reviews: placed.reviews });
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml(structured) }} />
      <ShopBar
        shop={page.shop}
        locale={locale}
        contentLocale={content}
        path={`/${content}/s/${slug}`}
        languages={page.languages.enabled}
        offOrigin={offOrigin}
      />
      {live ? <StorefrontLive slug={slug} enabled /> : null}
      <main id="content">
        <ShopPageView
          page={document.page}
          view={view}
          locale={locale}
          nextTime={nextTime}
          accent={accent}
          paper={paper}
          today={localDay(now, page.shop.timezone)}
        />
      </main>
      <SiteFooter locale={locale} offOrigin={offOrigin} hosted />
    </>
  );
}
