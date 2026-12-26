import "@krizaka/ui/product-page.css"; // its `data-focus` rule: on a phone a wide recording is enlarged on its excerpt

import { ProductLockup } from "@krizaka/ui";
import { cn } from "@krizaka/ui/cn";
import { Section, SectionHeading } from "@krizaka/ui/page";
import { SkipLink } from "@krizaka/ui/skip-link";
import { DeviceFrame } from "@krizaka/ui/step-showcase";
import type { Metadata } from "next";

import { ContactAction } from "@/components/home/ContactAction";
import { FactRows } from "@/components/home/FactRows";
import { HomeBar } from "@/components/home/HomeBar";
import { HomeFooter } from "@/components/home/HomeFooter";
import { HomeHero } from "@/components/home/HomeHero";
import { HomeSession } from "@/components/home/HomeSession";
import { MediaCaption } from "@/components/home/MediaCaption";
import { PlainFrame } from "@/components/home/PlainFrame";
import { ThemedLoop } from "@/components/home/ThemedLoop";
import { TradePicker } from "@/components/home/TradePicker";
import { BRAND_ID, endorsementIn, PRODUCT_NAME } from "@/lib/brand";
import { jsonLdHtml } from "@/lib/csp";
import { homeLoop, TRADES, tradeStill } from "@/lib/home-media";
import { accessState, anchor, homeContact, homeWords, LOOP_BOX, SECTIONS } from "@/lib/home-page";
import { asLocale, type Locale } from "@/lib/i18n";
import { pageMetadata, siteJsonLd } from "@/lib/seo";

type InLocale = Readonly<{ locale: Locale }>;

/** krizaka-internal#8032: the display steps of the tokens on a section's title, whose own size stops at 37 px. */
const TITLE = "block text-display-sm md:text-display-md xl:text-display-lg font-semibold tracking-tight";
/** A title that stands above its section takes the width it needs (the library holds every title to 24 characters). */
const WIDE_HEADING = "[&_.kz-heading-title]:max-w-[26em]! [&_.kz-heading-lead]:text-body-md!";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  return pageMetadata(asLocale((await params).locale), "home");
}

/** The width and height of the trades' stills. */
const STILL_SIZE = {
  coiffure: { width: 1280, height: 760 },
  entrainement: { width: 1280, height: 760 },
  promenade: { width: 1600, height: 900 },
} as const;

/** The page the product sets up for a trade, on three of them. */
function TradeSection({ locale }: InLocale) {
  const { trades, title, lead, ...words } = homeWords(locale).trade;
  return (
    <Section
      id={SECTIONS.trade}
      title={<span className={TITLE}>{title}</span>}
      lead={lead}
      divider
      className={WIDE_HEADING}
    >
      <TradePicker
        words={words}
        trades={TRADES.map((id) => {
          const { alt, ...said } = trades[id];
          return { id, ...said, still: { takes: tradeStill(id, locale), alt, ...STILL_SIZE[id] } };
        })}
      />
    </Section>
  );
}

/** A title beside its facts: what the client gets, what the product does not do. */
function FactSection({ id, title, rows }: Readonly<{ id: string; title: string; rows: readonly string[] }>) {
  return (
    <Section aria-labelledby={id} divider>
      <div className="grid gap-x-16 gap-y-2 md:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)]">
        <SectionHeading id={id} title={<span className={TITLE}>{title}</span>} />
        <FactRows rows={rows} />
      </div>
    </Section>
  );
}

/** The merchant's side: the hours page at the Mac window's size, and the phone app said as it is (no capture yet). */
function HoursSection({ locale }: InLocale) {
  const { shop, media, loop } = homeWords(locale);
  return (
    <Section
      id={SECTIONS.hours}
      title={<span className={TITLE}>{shop.title}</span>}
      lead={shop.lead}
      divider
      // The recording a phone enlarges is taller than its frame, which crops it: check:overflow reads the section's own overflow, not the frame's.
      className={cn(WIDE_HEADING, "overflow-y-clip")}
    >
      <div className="grid gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <figure className="m-0 grid content-start gap-4">
          <DeviceFrame
            kind="desktop"
            title={PRODUCT_NAME}
            ratio={LOOP_BOX.mac.ratio}
            className="shadow-none [&_[data-focus]]:shadow-none!"
          >
            <ThemedLoop
              takes={homeLoop("mac", locale)}
              alt={media.mac.alt}
              heading="media-mac"
              focus={LOOP_BOX.mac.focus}
              labels={loop}
            />
          </DeviceFrame>
          <MediaCaption id="media-mac" platform={media.mac.platform}>
            {media.mac.caption}
          </MediaCaption>
        </figure>
        <div className="grid content-start gap-10">
          <FactRows rows={shop.rows} />
          <figure className="m-0 grid grid-cols-[6rem_minmax(0,1fr)] items-end gap-5">
            <PlainFrame className="flex aspect-[9/19] items-center justify-center p-2 text-center">
              <span className="text-body-sm text-fg-secondary">{shop.pending.frame}</span>
            </PlainFrame>
            <MediaCaption platform={shop.pending.platform}>{shop.pending.caption}</MediaCaption>
          </figure>
        </div>
      </div>
    </Section>
  );
}

/**
 * The home the founder validated (krizaka-internal#8028, built by #8075): the product at work on its demo shop, and one way to
 * reach us. The page stays static: it reads no session, no database and no setting, and the bar's way in asks for the session
 * from the browser. The public export, closed, has no way in (krizaka-internal#8487).
 */
export default async function Home({ params }: Readonly<{ params: Promise<{ locale: string }> }>) {
  const locale = asLocale((await params).locale);
  const { skip, bar, client, limits, closing, hero } = homeWords(locale);
  return (
    <div className="[--kz-page-max:80rem]">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml(siteJsonLd(locale)) }} />
      <SkipLink href="#content">{skip}</SkipLink>
      <HomeBar
        locale={locale}
        words={bar}
        links={(["trade", "hours", "limits"] as const).map((id) => ({ href: anchor(id), label: bar[id] }))}
        brand={
          <ProductLockup
            id={BRAND_ID}
            name={PRODUCT_NAME}
            endorsement={endorsementIn(locale)}
            size={26}
            layout="inline"
            animated={false}
          />
        }
        sessionBar={<HomeSession locale={locale} placement="bar" />}
        sessionPanel={<HomeSession locale={locale} placement="panel" />}
      />
      <main id="content">
        <HomeHero locale={locale} />
        <TradeSection locale={locale} />
        <FactSection id={SECTIONS.client} {...client} />
        <HoursSection locale={locale} />
        <FactSection id={SECTIONS.limits} {...limits} />
        <Section
          id={SECTIONS.contact}
          title={<span className={TITLE}>{closing.title}</span>}
          divider
          spacing="lg"
          className={WIDE_HEADING}
        >
          <div className="grid gap-5">
            <ContactAction
              label={hero.actions}
              contact={{ href: homeContact(locale), label: hero.contact }}
              state={accessState(locale)}
            />
          </div>
        </Section>
      </main>
      <HomeFooter locale={locale} />
    </div>
  );
}
