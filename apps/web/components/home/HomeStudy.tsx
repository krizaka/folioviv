import { ActionBar } from "@krizaka/ui/action-bar";

import { homeContact, homeWords, SECTIONS } from "@/lib/home-page";
import type { Locale } from "@/lib/i18n";

import { candidates, STUDY_PHOTO } from "./home-pictures";

/** Half the page beside its words from 900 px up, the page's width below (home.css). */
const SIZES = "(min-width: 900px) 528px, 100vw";

/** The idea our films show, said for what it is: to come, not offered yet (the founder validated the idea on 2027-01-01). The one place that asks what the reader thinks of it. */
export function HomeStudy({ locale }: Readonly<{ locale: Locale }>) {
  const { study } = homeWords(locale);
  const [what, idea] = study.title;
  const [asked, answer] = study.ask;
  return (
    <div className="fv-study" data-reveal="">
      <div className="fv-study-picture">
        <picture>
          <source type="image/avif" srcSet={candidates(STUDY_PHOTO, "avif")} sizes={SIZES} />
          <source type="image/webp" srcSet={candidates(STUDY_PHOTO, "webp")} sizes={SIZES} />
          <img
            src={STUDY_PHOTO.fallback}
            alt={study.alt}
            width={STUDY_PHOTO.width}
            height={STUDY_PHOTO.height}
            loading="lazy"
            decoding="async"
          />
        </picture>
        <span className="fv-pill">{study.pill}</span>
      </div>
      <div className="fv-study-text">
        <h2 id={SECTIONS.study}>
          {what} <span className="fv-accent">{idea}</span>
        </h2>
        <p>{study.text}</p>
        <p>
          <b>{asked}</b> {answer}
        </p>
        <ActionBar label={study.actions} size="lg" actions={[{ href: homeContact(locale), label: study.cta }]} />
        <p className="fv-credit">{study.credit}</p>
      </div>
    </div>
  );
}
