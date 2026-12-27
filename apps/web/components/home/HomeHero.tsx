import { Page } from "@krizaka/ui/page";
import { PageHero } from "@krizaka/ui/page-hero";
import { DeviceFrame } from "@krizaka/ui/step-showcase";

import { homeLoop } from "@/lib/home-media";
import { accessState, anchor, homeContact, homeWords, LOOP_BOX } from "@/lib/home-page";
import type { Locale } from "@/lib/i18n";

import { ContactAction } from "./ContactAction";
import { MediaCaption } from "./MediaCaption";
import { PlainFrame } from "./PlainFrame";
import { ThemedLoop } from "./ThemedLoop";

/**
 * krizaka-internal#8032: `PageHero` puts its `aside` above the title on a phone; here it holds the action and the state of the access,
 * which belong under the words. The hero stays one column until each sentence of the title holds on one line beside the action.
 */
const WORDS_THEN_ACTION =
  "[--kz-hero-top:clamp(100px,9vw,124px)] [--kz-hero-bottom:clamp(28px,3.4vw,44px)] [&>.kz-frame]:gap-x-16! [&>.kz-frame]:gap-y-7! max-xl:[&>.kz-frame]:grid-cols-1! [&_.kz-hero-aside]:order-none! [&_.kz-hero-aside]:justify-start! [&_.kz-hero-lead]:max-w-[42rem]! [&_.kz-hero-lead]:text-body-lg!";

/** The promise, the one action and who may come in. */
function HeroWords({ locale }: Readonly<{ locale: Locale }>) {
  const { hero } = homeWords(locale);
  return (
    <PageHero
      backdrop="none"
      className={WORDS_THEN_ACTION}
      title={hero.title.map((sentence) => (
        <span
          key={sentence}
          className="block text-display-md font-semibold tracking-tight sm:text-display-lg min-[90rem]:text-display-xl"
        >
          {sentence}
        </span>
      ))}
      lead={hero.lead}
      aside={
        <div className="grid gap-4 xl:w-[26rem]">
          <ContactAction
            label={hero.actions}
            contact={{ href: homeContact(locale), label: hero.contact }}
            example={{ href: anchor("trade"), label: hero.example }}
            state={accessState(locale)}
            primary
          />
        </div>
      }
    />
  );
}

/** The client's side, on the two screens where it happens. From 64 rem they stand side by side at one height, their captions on the row below; under it, the phone first. */
function Recordings({ locale }: Readonly<{ locale: Locale }>) {
  const { hero, media, loop } = homeWords(locale);
  return (
    <Page className="grid gap-5 pb-[clamp(40px,6vw,80px)]">
      <div className="grid gap-x-4 gap-y-10 lg:grid-cols-[minmax(0,0.2484fr)_minmax(0,0.7516fr)]">
        <figure className="m-0 grid gap-4 sm:max-lg:grid-cols-[18rem_minmax(0,1fr)] sm:max-lg:items-end lg:row-span-2 lg:grid-rows-subgrid">
          {/* krizaka-internal#8032: DeviceFrame always draws a notch (over the shop's photo) and a shadow, both off here. */}
          <DeviceFrame
            kind="phone"
            ratio={LOOP_BOX.phone.ratio}
            className="mx-0 max-w-[19rem] shadow-none lg:max-w-none [&_[data-frame-screen]>span]:hidden"
          >
            <ThemedLoop takes={homeLoop("phone", locale)} alt={media.phone.alt} heading="media-phone" labels={loop} />
          </DeviceFrame>
          <MediaCaption id="media-phone" platform={media.phone.platform}>
            {media.phone.caption}
          </MediaCaption>
        </figure>
        <figure className="m-0 grid gap-4 lg:row-span-2 lg:grid-rows-subgrid">
          <PlainFrame className="aspect-video lg:aspect-auto lg:h-full [&_[data-focus]]:shadow-none!">
            <ThemedLoop
              takes={homeLoop("web", locale)}
              alt={media.web.alt}
              heading="media-web"
              focus={LOOP_BOX.web.focus}
              labels={loop}
            />
          </PlainFrame>
          <MediaCaption id="media-web" platform={media.web.platform}>
            {media.web.caption}
          </MediaCaption>
        </figure>
      </div>
      <p className="m-0 text-body-sm text-pretty text-fg-secondary">{hero.note}</p>
    </Page>
  );
}

/** The top of the home: the first screen, then the shop at work. */
export function HomeHero({ locale }: Readonly<{ locale: Locale }>) {
  return (
    <>
      <HeroWords locale={locale} />
      <Recordings locale={locale} />
    </>
  );
}
