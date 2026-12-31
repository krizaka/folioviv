import { Zigzag } from "@krizaka/ui/beta/word-marks";
import { PageHero } from "@krizaka/ui/page-hero";

import { homeDemo } from "@/lib/home-demo";
import { accessState, homeWords } from "@/lib/home-page";
import type { Locale } from "@/lib/i18n";

import { ContactAction } from "./ContactAction";
import { HomeDemo } from "./HomeDemo";

/** The bar floats over the page: the hero keeps its place. The words take less room than the salon's two screens beside them. */
const LAYOUT =
  "[--kz-hero-top:clamp(6.25rem,9vw,8rem)] [--kz-hero-bottom:clamp(2.5rem,5vw,4.5rem)] min-[75rem]:[&>.kz-frame]:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]!";

/** The first screen: the promise, who may come in, the one action, and a client who books alone. */
export function HomeHero({ locale }: Readonly<{ locale: Locale }>) {
  const { hero, demo } = homeWords(locale);
  const [who, promise] = hero.title;
  return (
    <PageHero
      backdrop="none"
      className={LAYOUT}
      title={
        <span className="block text-display-lg font-bold tracking-tight sm:text-display-xl">
          <span className="block">{who}</span> <Zigzag className="text-accent">{promise}</Zigzag>
        </span>
      }
      lead={hero.lead}
      status={accessState(locale)}
      asideOn="after"
      aside={<HomeDemo view={homeDemo(locale, demo)} words={demo} />}
    >
      <ContactAction locale={locale} primary />
    </PageHero>
  );
}
