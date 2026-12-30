import "../globals.css";
import "@krizaka/ui/blocks.css";
import "@krizaka/ui/story.css"; // the story pieces the storefront work draws: the template picker's tiles (ChoiceGrid)

import { org } from "@krizaka/org";
import { cn } from "@krizaka/ui/cn";
import { MotionObserver } from "@krizaka/ui/motion";
import { ThemeProvider, ThemeScript } from "@krizaka/ui/theme";
import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";

import { RoutePageTransition } from "@/components/RoutePageTransition";
import { StageNotice } from "@/components/StageNotice";
import { indexableOn, publicHost } from "@/lib/indexing";
import { getDictionary, type Locale, LOCALES, PAGE_LOCALES, type PageLocale, uiLocaleOf } from "@/lib/i18n";
import { publicBuild } from "@/lib/build-target";
import { requestNonce } from "@/lib/request-nonce";
import { shopDisplay, shopSans } from "@/lib/shop-fonts";
import { KRIZAKA_URL, SITE_URL } from "@/lib/site";

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export function generateStaticParams() {
  // The public export holds the product's own two languages: the Spanish pages are shop pages, which it does not carry.
  return (publicBuild ? LOCALES : PAGE_LOCALES).map((locale) => ({ locale }));
}

export const dynamicParams = false;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = getDictionary(LOCALES.includes(locale as Locale) ? (locale as Locale) : "en");
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: t.meta.siteName, template: t.meta.titleTemplate.replace("{title}", "%s") },
    description: t.meta.description,
    applicationName: t.meta.siteName,
    authors: [{ name: org.company.tradeName, url: KRIZAKA_URL }],
    // Closed to search engines unless the setting is explicitly on for the configured public host (the header and robots.txt say it too, lib/indexing.ts).
    ...(indexableOn(publicHost()) ? {} : { robots: { index: false, follow: false, noarchive: true } }),
  };
}

/** zod's global configuration, set before its first schema is built (zod/v4/core: `globalThis.__zod_globalConfig`). */
const ZOD_JITLESS = "globalThis.__zod_globalConfig={jitless:true};";

/** The root of every page, in the language of the address, in the theme of the reader's system until they choose one (their `kz-theme` wins). */
export default async function LocaleLayout({
  children,
  params,
}: Readonly<{ children: React.ReactNode; params: Promise<{ locale: string }> }>) {
  const { locale } = await params;
  if (!PAGE_LOCALES.includes(locale as PageLocale)) notFound();
  // The nonce of a shop page's strict policy (proxy.ts sets it on the request): it signs the page's two inline scripts, the theme and zod's switch.
  const nonce = await requestNonce();
  return (
    <html lang={locale} data-surface="product" suppressHydrationWarning>
      <head>
        <ThemeScript defaultMode="system" nonce={nonce} />
        {/* Before any chunk: zod 4 probes `Function("")` as it builds its first object schema, and with no 'unsafe-eval' the CSP reports the probe as a
            `script-src` violation (krizaka-internal#4137). zod reads this switch from `globalThis` (no byte in the bundle); its parser is then the interpreted one. */}
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: ZOD_JITLESS }} />
      </head>
      <body
        className={cn(
          shopSans.variable,
          shopDisplay.variable,
          "kz-shop-fonts min-h-screen bg-surface-0 text-fg antialiased selection:bg-accent selection:text-on-accent",
        )}
      >
        <ThemeProvider defaultMode="system">
          <StageNotice locale={uiLocaleOf(locale as PageLocale)} />
          <RoutePageTransition>{children}</RoutePageTransition>
          <MotionObserver />
        </ThemeProvider>
      </body>
    </html>
  );
}
