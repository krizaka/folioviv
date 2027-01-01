import { VideoIcon } from "@krizaka/icons";
import { ActionBar } from "@krizaka/ui/action-bar";

import { accessState, anchor, HERO_ACTIONS, homeContact, homeWords, SECTIONS } from "@/lib/home-page";
import type { Locale } from "@/lib/i18n";

import { HeroNotice } from "./HeroNotice";
import { candidates, HERO_PHOTO } from "./home-pictures";

/** The photo is as wide as a phone's screen, and a fixed column beside the words from 900 px up (home.css). */
const SIZES = "(min-width: 900px) 460px, 100vw";

/**
 * The first screen: the coach teaches, his hands taken, and a booking lands beside him. On a phone the title is read on the photo;
 * the `h1` says the same words under it, drawn from 900 px up. Then the lead, the one action, who may come in, and the way to the
 * idea our films show.
 */
export function HomeHero({ locale }: Readonly<{ locale: Locale }>) {
  const { hero } = homeWords(locale);
  const [who, promise] = hero.title;
  const [place, hands] = hero.tag;
  const [asked, answer] = hero.films;
  return (
    <header className="fv-hero">
      <div className="fv-shot">
        <picture>
          <source type="image/avif" srcSet={candidates(HERO_PHOTO, "avif")} sizes={SIZES} />
          <source type="image/webp" srcSet={candidates(HERO_PHOTO, "webp")} sizes={SIZES} />
          <img
            src={HERO_PHOTO.fallback}
            alt={hero.alt}
            width={HERO_PHOTO.width}
            height={HERO_PHOTO.height}
            fetchPriority="high"
            decoding="async"
          />
        </picture>
        <p className="fv-shot-tag">
          <b>{place}</b>
          {hands}
        </p>
        <div className="fv-shot-foot">
          <HeroNotice notices={hero.notices} />
          <p className="fv-shot-title theme-dark" aria-hidden>
            <span>{who}</span>
            <span>{promise}</span>
          </p>
        </div>
      </div>
      <div className="fv-pitch">
        <h1 className="fv-title">
          <span>{who}</span> <span className="fv-accent">{promise}</span>
        </h1>
        <p className="fv-lead">{hero.lead}</p>
        <ActionBar
          id={HERO_ACTIONS}
          label={hero.actions}
          size="lg"
          primaryFirst
          actions={[
            { href: homeContact(locale), label: hero.contact },
            { href: anchor("demo"), label: hero.demo },
          ]}
        />
        <p className="fv-state">{accessState(locale)}</p>
        <a className="fv-films" href={`#${SECTIONS.study}`}>
          <VideoIcon aria-hidden />
          <span>
            <b>{asked}</b> {answer}
          </span>
        </a>
        <p className="fv-credit">{hero.credit}</p>
      </div>
    </header>
  );
}
