/* Search engines and AI assistants (the Krizaka family contract, scripts/check-seo-family.mjs): canonical, hreflang,
   social cards and the JSON-LD of the site, every node leading back to the Krizaka Organization (the publisher). */
import type { Metadata } from "next";

import { formatMoney } from "./format";
import { getDictionary, type Locale } from "./i18n";
import { DOC_IDS, type DocId, KRIZAKA_URL, LICENSE_URL, type PageId, pagePath, REPO_URL, SITE_URL } from "./site";

export const ORG_ID = `${KRIZAKA_URL}/#organization`;
const ORG = { "@type": "Organization", "@id": ORG_ID, name: "Krizaka", url: KRIZAKA_URL };
export const OG_IMAGE = `${SITE_URL}/og.png`;

/** The search bots and AI crawlers the whole family welcomes — the same list on every site. */
export const CRAWLERS = [
  "Googlebot",
  "Google-Extended",
  "Bingbot",
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "PerplexityBot",
  "Perplexity-User",
  "Claude-SearchBot",
  "Claude-User",
  "ClaudeBot",
  "anthropic-ai",
  "Applebot",
  "Applebot-Extended",
  "CCBot",
] as const;

const url = (locale: Locale, page: PageId) => `${SITE_URL}${pagePath(locale, page)}`;

function pageTitleOf(t: ReturnType<typeof getDictionary>, page: PageId): string {
  if (page === "privacy") return t.privacy.title;
  if (page === "terms") return t.terms.title;
  if (page === "explore") return t.explore.title;
  if (page === "pricing") return t.pricing.title;
  if (page === "download") return t.download.title;
  if (page === "home") return t.landing.title;
  if (page === "docs") return t.docs.title;
  return t.docs.pages[page.slice("docs/".length) as DocId].title;
}

export function pageMetadata(locale: Locale, page: PageId): Metadata {
  const t = getDictionary(locale);
  const pageTitle = pageTitleOf(t, page);
  const title = page === "home" ? `${t.meta.siteName} · ${t.landing.title}` : `${pageTitle} · ${t.meta.siteName}`;
  const description = t.meta.description;
  return {
    title: { absolute: title },
    description,
    alternates: {
      canonical: url(locale, page),
      languages: { en: url("en", page), fr: url("fr", page), "x-default": url("fr", page) },
    },
    openGraph: {
      type: "website",
      siteName: t.meta.siteName,
      title,
      description,
      url: url(locale, page),
      locale: locale === "en" ? "en_CA" : "fr_CA",
      alternateLocale: locale === "en" ? "fr_CA" : "en_CA",
      images: [{ url: OG_IMAGE, width: 1200, height: 630, alt: t.meta.siteName }],
    },
    twitter: { card: "summary_large_image", title, description, images: [OG_IMAGE] },
  };
}

/** The site and the application it presents, both published by Krizaka. Nothing is offered: no `offers`, no store. */
export function siteJsonLd(locale: Locale) {
  const t = getDictionary(locale);
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${SITE_URL}/#website`,
        url: `${SITE_URL}/`,
        name: t.meta.siteName,
        inLanguage: ["en", "fr"],
        publisher: ORG,
      },
      {
        "@type": "SoftwareApplication",
        "@id": `${SITE_URL}/#software`,
        name: t.meta.siteName,
        url: `${SITE_URL}/`,
        description: t.meta.description,
        applicationCategory: "BusinessApplication",
        operatingSystem: "Web",
        isAccessibleForFree: true,
        license: LICENSE_URL,
        codeRepository: REPO_URL,
        publisher: ORG,
        isPartOf: { "@id": `${SITE_URL}/#website` },
      },
    ],
  };
}

/** llms.txt (llmstxt.org): what the site is, its pages, its source and its publisher. */
export function llmsText(): string {
  const en = getDictionary("en");
  return `# ${en.meta.siteName}

> ${en.meta.description}
> A product of Krizaka (Montréal), in development: sign-up is closed. For studios, salons and the self-employed in Québec: appointment booking, bilingual GST/QST invoices exact to the cent, a balanced ledger, and a tax report prepared for Revenu Québec, which the merchant reviews and files (${en.meta.siteName} never files). Not for restaurants, cafés, bars or bakeries with on-site consumption.

## Key pages

- [${en.meta.siteName}](${SITE_URL}/en) · [${en.meta.siteName} (fr)](${SITE_URL}/fr): what it does and how
- [${en.privacy.title}](${SITE_URL}/en/privacy) · [${getDictionary("fr").privacy.title} (fr)](${SITE_URL}/fr/privacy)
- [${en.terms.title}](${SITE_URL}/en/terms) · [${getDictionary("fr").terms.title} (fr)](${SITE_URL}/fr/terms)
- [${en.pricing.title}](${SITE_URL}/en/pricing) · [${getDictionary("fr").pricing.title} (fr)](${SITE_URL}/fr/pricing): the plans, read from the price catalogue
- [${en.docs.title}](${SITE_URL}/en/docs) · [${getDictionary("fr").docs.title} (fr)](${SITE_URL}/fr/docs): the owner's guide, five pages
${DOC_IDS.map((id) => `  - [${en.docs.pages[id].title}](${SITE_URL}/en/docs/${id})`).join("\n")}
- [Contact ${en.meta.siteName}](${KRIZAKA_URL}/en/contact?topic=folioviv): the one way to reach the team

## Source

- [${en.meta.siteName} repository](${REPO_URL}): the app, its BFF and its schema (FSL-1.1-ALv2, [licence](${LICENSE_URL}))

## Publisher

- [Krizaka](${KRIZAKA_URL}): the company, a software studio in Montréal

Languages: English and French. Sitemap: ${SITE_URL}/sitemap.xml
`;
}

/** The shop's share picture, on the shop's own origin (never the app's): `/{locale}/s/{slug}/og.png`. */
export const shopImageUrl = (origin: string, slug: string, locale: string): string =>
  `${origin}/${locale}/s/${slug}/og.png`;

/** The first letter of the first two words of the name, upper case: the mark of a shop with no logo. */
export function shopInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => [...word][0]?.toLocaleUpperCase() ?? "")
    .join("");
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
const hourMinute = (time: string): string => time.slice(0, 5);

function priceRangeOf(pricesCents: readonly number[], locale: Locale): string | null {
  if (pricesCents.length === 0) {
    return null;
  }
  const low = formatMoney(Math.min(...pricesCents), locale);
  const high = formatMoney(Math.max(...pricesCents), locale);
  return low === high ? low : `${low} – ${high}`;
}

export interface ShopLd {
  name: string;
  url: string;
  description: string | null;
  area: string | null;
  windows: readonly { weekday: number; startsAt: string; endsAt: string }[];
  /** The listed prices of the services that have one (not « on quote », not free). */
  pricesCents: readonly number[];
  /** Set only when the page shows the score (the administrator's review rules): the same figures. */
  rating: { value: number; count: number } | null;
  locale: Locale;
}

/** A shop's `LocalBusiness`, limited to what its page shows: a field with no source on the page is absent. */
export function shopJsonLd(shop: ShopLd) {
  const priceRange = priceRangeOf(shop.pricesCents, shop.locale);
  return {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    name: shop.name,
    url: shop.url,
    ...(shop.description ? { description: shop.description } : {}),
    ...(shop.area ? { areaServed: shop.area } : {}),
    ...(shop.windows.length
      ? {
          openingHoursSpecification: shop.windows.map((w) => ({
            "@type": "OpeningHoursSpecification",
            dayOfWeek: WEEKDAYS[w.weekday],
            opens: hourMinute(w.startsAt),
            closes: hourMinute(w.endsAt),
          })),
        }
      : {}),
    ...(priceRange ? { priceRange } : {}),
    ...(shop.rating
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: shop.rating.value,
            reviewCount: shop.rating.count,
          },
        }
      : {}),
  };
}
