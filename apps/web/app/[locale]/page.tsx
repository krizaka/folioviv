import "@krizaka/ui/beta.css"; // the look of the live booking and of the drawn stroke

import { ProductLockup } from "@krizaka/ui";
import { CtaPanel } from "@krizaka/ui/cta-panel";
import { DescriptionList } from "@krizaka/ui/description-list";
import { Page, Section } from "@krizaka/ui/page";
import { SkipLink } from "@krizaka/ui/skip-link";
import type { Metadata } from "next";

import { ContactAction } from "@/components/home/ContactAction";
import { HomeBar } from "@/components/home/HomeBar";
import { HomeFooter } from "@/components/home/HomeFooter";
import { HomeHero } from "@/components/home/HomeHero";
import { HomeSession } from "@/components/home/HomeSession";
import { HomeWeek } from "@/components/home/HomeWeek";
import { BRAND_ID, endorsementIn, PRODUCT_NAME } from "@/lib/brand";
import { jsonLdHtml } from "@/lib/csp";
import { homeWeek } from "@/lib/home-demo";
import { accessState, anchor, homeWords, SECTIONS } from "@/lib/home-page";
import { asLocale } from "@/lib/i18n";
import { pageMetadata, siteJsonLd } from "@/lib/seo";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  return pageMetadata(asLocale((await params).locale), "home");
}

/**
 * The home of krizaka-internal#8651: a client takes a free time and the shop's agenda receives it, then the week that decides the
 * days offered, what the product does not do, and one way to reach us. The page stays static: it reads no session, no database and
 * no setting, and the bar's way in asks for the session from the browser. The public export, closed, has no way in (krizaka-internal#8487).
 */
export default async function Home({ params }: Readonly<{ params: Promise<{ locale: string }> }>) {
  const locale = asLocale((await params).locale);
  const { skip, bar, hours, limits, closing } = homeWords(locale);
  return (
    <div className="[--kz-page-max:80rem]">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml(siteJsonLd(locale)) }} />
      <SkipLink href="#content">{skip}</SkipLink>
      <HomeBar
        locale={locale}
        words={bar}
        links={(["hours", "limits"] as const).map((id) => ({ href: anchor(id), label: bar[id] }))}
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
        <Section id={SECTIONS.hours} title={hours.title} lead={hours.lead} divider>
          <div className="grid gap-10">
            <div className="grid gap-4">
              <HomeWeek view={homeWeek(locale, hours)} />
              <p className="m-0 text-body-sm text-pretty text-fg-secondary">{hours.note}</p>
            </div>
            <DescriptionList layout="rows" items={hours.facts} />
          </div>
        </Section>
        <Section id={SECTIONS.limits} title={limits.title} lead={limits.lead} divider>
          <DescriptionList layout="rows" items={limits.facts} />
        </Section>
        <Page className="pb-14 lg:pb-20">
          <CtaPanel id={SECTIONS.contact} title={closing.title} body={accessState(locale)}>
            <ContactAction locale={locale} />
          </CtaPanel>
        </Page>
      </main>
      <HomeFooter locale={locale} />
    </div>
  );
}
