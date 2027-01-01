import "@/components/home/home.css"; // what the blocks do not draw yet: the photo and its notice, the two sides on a phone, the seven days

import { ProductLockup } from "@krizaka/ui";
import { ActionBar } from "@krizaka/ui/action-bar";
import { CtaPanel } from "@krizaka/ui/cta-panel";
import { DescriptionList } from "@krizaka/ui/description-list";
import { Page } from "@krizaka/ui/page";
import { SkipLink } from "@krizaka/ui/skip-link";
import type { Metadata } from "next";
import type { ReactNode } from "react";

import { HeldAction } from "@/components/home/HeldAction";
import { HomeBar } from "@/components/home/HomeBar";
import { HomeDemo } from "@/components/home/HomeDemo";
import { HomeFooter } from "@/components/home/HomeFooter";
import { HomeHero } from "@/components/home/HomeHero";
import { HomeSession } from "@/components/home/HomeSession";
import { HomeStudy } from "@/components/home/HomeStudy";
import { HomeWeek } from "@/components/home/HomeWeek";
import { BRAND_ID, endorsementIn, PRODUCT_NAME } from "@/lib/brand";
import { jsonLdHtml } from "@/lib/csp";
import { homeDemo, homeWeek } from "@/lib/home-demo";
import { accessState, anchor, BAR_SECTIONS, HERO_ACTIONS, homeContact, homeWords, SECTIONS } from "@/lib/home-page";
import { asLocale, type Locale } from "@/lib/i18n";
import { pageMetadata, siteJsonLd } from "@/lib/seo";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  return pageMetadata(asLocale((await params).locale), "home");
}

/** A section's head: its title, the last words in the brand's green, and one or two sentences. */
function Head({ id, title, lead }: Readonly<{ id: string; title: readonly string[]; lead: ReactNode }>) {
  const [says, accent] = title;
  return (
    <div className="fv-head" data-reveal="">
      <h2 id={id}>
        {says} {accent && <span className="fv-accent">{accent}</span>}
      </h2>
      <p>{lead}</p>
    </div>
  );
}

/** The bar: the brand, the page's three sections, and the way in. The closed public export has no way in: `HomeSession` is swapped there. */
function Bar({ locale }: Readonly<{ locale: Locale }>) {
  const { bar } = homeWords(locale);
  return (
    <HomeBar
      locale={locale}
      words={bar}
      links={BAR_SECTIONS.map((id) => ({ href: anchor(id), label: bar[id] }))}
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
  );
}

/**
 * The home of krizaka-internal#8849, made for a phone first: a coach teaches, his hands taken, and his clients book alone. The
 * reader takes a free time and sees it land in his agenda, closes a day, reads the idea our films show and what the product does
 * not do, then one way to reach us. The page stays static: it reads no session, no database and no setting, and the bar's way in
 * asks for the session from the browser. The public export, closed, has no way in (krizaka-internal#8487).
 */
export default async function Home({ params }: Readonly<{ params: Promise<{ locale: string }> }>) {
  const locale = asLocale((await params).locale);
  const { skip, hero, demo, hours, limits, closing, held } = homeWords(locale);
  const contact = homeContact(locale);
  return (
    <div className="fv-home [--kz-page-max:70rem]">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml(siteJsonLd(locale)) }} />
      <SkipLink href="#content">{skip}</SkipLink>
      <Bar locale={locale} />
      <main id="content">
        <Page className="pb-14 lg:pb-20">
          <HomeHero locale={locale} />
          <section className="fv-band" aria-labelledby={SECTIONS.demo}>
            <Head id={SECTIONS.demo} title={demo.title} lead={demo.lead} />
            <div data-reveal="">
              <HomeDemo view={homeDemo(locale, demo)} words={demo} />
            </div>
            <DescriptionList className="fv-facts" layout="rows" items={hours.facts} data-reveal="" />
          </section>
          <section className="fv-band" aria-labelledby={SECTIONS.hours}>
            <Head id={SECTIONS.hours} title={hours.title} lead={hours.lead} />
            <div data-reveal="">
              <HomeWeek view={homeWeek(locale, hours)} />
            </div>
          </section>
          <section className="fv-band" aria-labelledby={SECTIONS.study}>
            <HomeStudy locale={locale} />
          </section>
          <section className="fv-band" aria-labelledby={SECTIONS.limits}>
            <Head id={SECTIONS.limits} title={[limits.title]} lead={limits.lead} />
            <DescriptionList layout="rows" items={limits.facts} data-reveal="" />
          </section>
          <CtaPanel
            className="fv-close"
            id={SECTIONS.contact}
            title={closing.title}
            body={`${closing.text} ${accessState(locale)}`}
            reveal
          >
            <ActionBar label={hero.actions} size="lg" actions={[{ href: contact, label: hero.contact }]} />
          </CtaPanel>
        </Page>
        <HeldAction summary={held} first={HERO_ACTIONS} last={SECTIONS.contact}>
          <ActionBar label={hero.actions} primaryFirst actions={[{ href: contact, label: hero.contact }]} />
        </HeldAction>
      </main>
      <HomeFooter locale={locale} />
    </div>
  );
}
