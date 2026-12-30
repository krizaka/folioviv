import type { FramePaper } from "@folioviv/core";
import { Badge } from "@krizaka/ui/badge";
import { cn } from "@krizaka/ui/cn";
import { OpeningHours } from "@krizaka/ui/opening-hours";
import { PaperGrain } from "@krizaka/ui/page";
import type { ShopPage } from "@krizaka/ui/shop";
import { ShopFrame, ShopSection } from "@krizaka/ui/shop";
import { BookingCard, BookingSection, type BookingTime, HoursSection } from "@krizaka/ui/shop/booking";
import { BulletinSection } from "@krizaka/ui/shop/bulletin";
import { FaqSection } from "@krizaka/ui/shop/faq";
import { GallerySection } from "@krizaka/ui/shop/gallery";
import { HeroSection } from "@krizaka/ui/shop/hero";
import { PoliciesSection } from "@krizaka/ui/shop/policies";
import { ServicesSection } from "@krizaka/ui/shop/services";
import { SocialSection } from "@krizaka/ui/shop/social";
import { StorySection } from "@krizaka/ui/shop/story";
import { TeamSection } from "@krizaka/ui/shop/team";
import { VideoSection } from "@krizaka/ui/shop/video";
import { VisitSection } from "@krizaka/ui/shop/visit";
import Image from "next/image";
import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { preload } from "react-dom";

import { ButtonLink } from "@/components/ButtonLink";
import { MapSetup } from "@/components/shop/MapSetup";
import { ShopMosaic } from "@/components/shop/ShopMosaic";
import { ShopReviews } from "@/components/shop/ShopReviews";
import { ShopVideoLazy } from "@/components/shop/ShopVideoLazy";
import { coverPhoneSet, coverSizes, coverSrcSet, PHONE_MEDIA } from "@/lib/cover-renditions";
import { type Locale, translator } from "@/lib/i18n";
import { defaultBanner } from "@/lib/org-defaults";
import { photoLedger, type PhotoPool, planPhotos } from "@/lib/shop-page-media";
import type { StorefrontView } from "@/lib/storefront";

const PLATFORMS = ["tiktok", "youtube-shorts", "instagram"] as const;
type Platform = (typeof PLATFORMS)[number];
const isPlatform = (value: string): value is Platform => (PLATFORMS as readonly string[]).includes(value);

/** The hero's own « Book »: while it is on the screen, the phone bar that repeats it hides. */
const HERO_BOOK = "hero-book";

export interface ShopPageViewProps {
  page: ShopPage;
  view: StorefrontView;
  locale: Locale;
  /** The preset's paper and its tested accents are the frame's own: the page only names the preset and the density. */
  accent?: string;
  /** The paper under the page (the applied template's, when the notebook storefront is on); none = the look's own. */
  paper?: FramePaper;
  /** The shop's day (`2026-10-27`) for the bulletin board. */
  today: string;
  /** The shop's next free time (`nextFreeTimeOf`), when a time is free: the closing call, the phone bar and the booking card say it. */
  nextTime?: BookingTime;
}

type Section = ShopPage["sections"][number];
type Args<K extends Section["type"]> = { section: Extract<Section, { type: K }>; c: Ctx };
type Ctx = {
  view: StorefrontView;
  t: ReturnType<typeof translator>;
  text: (value: { fr?: string; en?: string } | undefined) => string | undefined;
  titleOf: (section: Section, fallback: string) => string;
  plan: ReturnType<typeof planPhotos>;
  claim: ReturnType<typeof photoLedger>;
  contact: StorefrontView["contact"];
  community: StorefrontView["community"];
  today: string;
  nextTime: BookingTime | undefined;
  playLabels: Record<Platform, string>;
  notice: string;
  locale: Locale;
  platformName: (p: Platform) => string;
  hoursKey: string | undefined;
};
const commonOf = (section: Section) => ({ id: section.key, "data-shop-key": section.key }) as const;

/**
 * A fact on the hero is drawn over the shop's photo: it wears the `scrim` tone (white on a 60 % black veil, whatever the theme and the photo), never a
 * tinted tone whose text follows the theme (green on a dark photo was unreadable in the light theme, folioviv#567).
 */
function heroFact(
  b: NonNullable<Args<"hero">["section"]["blocks"]>[number],
  { view, community }: Pick<Ctx, "view" | "community">,
): ReactNode {
  if (b.settings.kind === "open-now" && view.status) {
    return (
      <Badge key={b.key} tone="scrim" dot={view.status.open} size="md">
        {view.status.label}
        {view.status.detail ? ` · ${view.status.detail}` : ""}
      </Badge>
    );
  }
  if (b.settings.kind === "area" && view.area) {
    return (
      <Badge key={b.key} tone="scrim" size="md">
        {view.area}
      </Badge>
    );
  }
  if (b.settings.kind === "score" && community?.reviews) {
    return (
      <Badge key={b.key} tone="scrim" size="md">
        {community.reviews.scoreText}
      </Badge>
    );
  }
  return null;
}

/** A photo hero with no photo wears the org JSON's default banner for the shop's name (a decorative picture: no alt); `identity` needs none. */
function bannerOf(id: string) {
  const banner = defaultBanner(id);
  return banner ? { src: banner.src, alt: "", srcSet: banner.srcSet } : undefined;
}

/** The shop's mark; with a second file for the dark theme both are drawn and the theme's rule shows one (`.kz-logo-*`, globals.css). */
function Mark({
  onLight,
  dark,
  alt,
  className,
}: Readonly<{ onLight: string; dark: string | null; alt: string; className: string }>) {
  if (!dark) return <Image src={onLight} alt={alt} width={64} height={64} unoptimized className={className} />;
  return (
    <>
      <Image
        src={onLight}
        alt={alt}
        width={64}
        height={64}
        unoptimized
        loading="lazy"
        className={cn(className, "kz-logo-onLight")}
      />
      <Image
        src={dark}
        alt={alt}
        width={64}
        height={64}
        unoptimized
        loading="lazy"
        className={cn(className, "kz-logo-dark")}
      />
    </>
  );
}

/** The shop's own logo, drawn once on the page; a shop with none has no mark here, never a default picture in its place. */
function ownLogo({ view, claim }: Pick<Ctx, "view" | "claim">, alt: string): ReactNode {
  const onLight = claim(view.logoUrl);
  if (!onLight) {
    return undefined;
  }
  return (
    <Mark
      key="logo"
      onLight={onLight}
      dark={claim(view.logoDarkUrl) ?? null}
      alt={alt}
      className="rounded-lg object-cover"
    />
  );
}

/** « Book », then the phone where the hero has room for it. */
function heroActions({ view, t, contact }: Ctx, withCall: boolean): ReactNode {
  return (
    <>
      <ButtonLink id={HERO_BOOK} href={view.bookHref} size="lg" variant="primary">
        {t("console.shopPage.book")}
      </ButtonLink>
      {withCall && contact?.phone && contact.phoneHref ? (
        <ButtonLink href={contact.phoneHref} size="md" variant="ghost" className="min-h-11">
          {t("console.shopPage.call")} {contact.phone}
        </ButtonLink>
      ) : null}
    </>
  );
}

/** The hero that needs no photo: the shop's own mark or its initials, then where, how much and when. No text is drawn over a photo. */
function identityFacts(section: Args<"hero">["section"], c: Ctx) {
  const { view, community } = c;
  const shows = new Set((section.blocks ?? []).map((b) => b.settings.kind));
  const reviews = shows.has("score") ? community?.reviews : null;
  return {
    mark: ownLogo(c, ""),
    status: shows.has("open-now") ? (view.status ?? undefined) : undefined,
    score: reviews ? { value: reviews.scoreText, label: reviews.countText } : undefined,
    // The booking card says the next free time where it is drawn.
    answers: view.answers.map((answer) => ({ ...answer, onCard: answer.id === "when" })),
  };
}

function heroSection({ section, c }: Args<"hero">): ReactNode {
  const { view, text, plan } = c;
  const identity = section.variant === "identity";
  const drawn = identity
    ? identityFacts(section, c)
    : { facts: [ownLogo(c, view.name), ...(section.blocks ?? []).map((b) => heroFact(b, c))] };
  const cover = plan.cover && {
    src: plan.cover.src,
    alt: plan.cover.alt,
    video: plan.cover.video,
    srcSet: coverSrcSet(plan.cover.src),
    phone: coverPhoneSet(plan.cover.src),
  };
  return (
    <HeroSection
      {...commonOf(section)}
      {...drawn}
      variant={section.variant === "tv" ? "poster" : section.variant}
      focus={section.settings.focus}
      title={view.name}
      lead={text(section.text?.lead) ?? view.tagline ?? undefined}
      actions={heroActions(c, identity)}
      cover={cover ?? (identity ? undefined : bannerOf(view.name))}
    />
  );
}

/** The shop's services this section shows: all of them, or the ones the owner picked. */
function servicesOf({ settings, blocks }: Args<"services">["section"], view: StorefrontView) {
  if (settings.source === "all") {
    return view.services;
  }
  const picked = new Set((blocks ?? []).flatMap((b) => (b.type === "service" ? [b.settings.serviceId] : [])));
  return view.services.filter((s) => picked.has(s.id));
}

function servicesSection({ section, c }: Args<"services">): ReactNode {
  const { view, t, text } = c;
  const title = (fallback: string) => c.titleOf(section, fallback);
  const lead = text(section.text?.lead);
  const common = commonOf(section);
  const services = servicesOf(section, view)
    .slice(0, section.variant === "cards" ? 6 : undefined)
    .map((s) => ({
      id: s.id,
      name: s.name,
      price: s.price,
      priceFrom: s.priceFrom ?? undefined,
      duration: s.duration,
      capacity: s.capacity ?? undefined,
      description: s.description ?? undefined,
      included: s.included,
      popular: Boolean(s.tag),
      href: s.href,
    }));
  if (!services.length) {
    return null;
  }
  const aside =
    section.settings.aside === "hours" && c.hoursKey === section.key ? (
      <OpeningHours
        label={t("console.shopPage.hours")}
        days={view.hours.days}
        today={view.hours.today}
        status={view.hours.status}
      />
    ) : undefined;
  return (
    <ServicesSection
      {...common}
      variant={section.variant}
      services={services}
      title={title(t("console.shopPage.servicesTitle"))}
      lead={lead ?? t("console.shopPage.servicesLead")}
      groupBy={section.settings.groupBy}
      columns={section.settings.columns}
      aside={aside}
      showIncluded={section.settings.included}
      chooseLabel={t("console.shopPage.choose")}
      popularLabel={t("console.shopPage.popular")}
      listLabel={t("console.shopPage.servicesLabel")}
      linkAs={Link}
    />
  );
}

function bookingSection({ section, c }: Args<"booking">): ReactNode {
  const { view, t, plan, contact } = c;
  const base = {
    ...commonOf(section),
    variant: section.variant,
    label: t("console.shopPage.book"),
    href: view.bookHref,
    actionLabel: t("console.shopPage.book"),
    title: t("console.shopPage.closingTitle"),
    body: t("console.shopPage.closingBody"),
    nextTime: c.nextTime,
    nextTimeLabel: t("console.shopPage.nextFreeTime"),
    hideWhileVisible: `#${HERO_BOOK}`,
    linkAs: Link,
  };
  if (section.variant === "next" && c.nextTime) {
    return <BookingSection {...base} title={t("console.shopPage.nextPlace", { time: c.nextTime.label })} />;
  }
  if (section.variant !== "closing") {
    return <BookingSection {...base} />;
  }
  const photo = plan.sections[section.key]?.[0];
  return (
    <BookingSection
      {...base}
      photo={photo ? { src: photo.src, alt: photo.alt, srcSet: coverSrcSet(photo.src) } : undefined}
      // The mark stands in for a photo, once: the logo the hero already shows is not drawn again.
      mark={ownLogo(c, "")}
      secondary={contact?.phoneHref ? { label: t("console.shopPage.call"), href: contact.phoneHref } : undefined}
    />
  );
}

function teamSection({ section, c }: Args<"team">): ReactNode {
  const { view, t, text } = c;
  const title = (fallback: string) => c.titleOf(section, fallback);
  const lead = text(section.text?.lead);
  const common = commonOf(section);
  return view.team.length ? (
    <TeamSection
      {...common}
      variant={section.variant}
      members={view.team.map((m) => ({ id: m.id, name: m.name, role: m.state ?? undefined }))}
      title={title(t("console.journey.team"))}
      lead={lead ?? t("console.journey.teamLead")}
    />
  ) : null;
}

/** What each drawing of a visit section says: the hours, the areas, or both. */
const VISIT_TITLES = { card: "hours", map: "zones", split: "whereWhen" } as const;

/** The drawing of a visit section that has a place: the split says the hours with the areas, the map the areas only. */
function visitSection({ section, c }: Args<"visit">): ReactNode {
  const { view, t, contact } = c;
  const title = (fallback: string) => c.titleOf(section, fallback);
  const common = commonOf(section);
  const mapped =
    section.variant !== "card" && view.map
      ? {
          label: t("console.shopPage.mapLabel"),
          center: view.map.center,
          zoom: view.map.zoom,
          places: view.map.places.map((p) => ({ position: p.position, label: p.name })),
          showLabel: t("console.shopPage.mapShow"),
        }
      : undefined;
  const placed = saysPlace(section, view);
  const saysHours = c.hoursKey === section.key;
  // A section that does not say the hours is not the card of them; a place with the hours is drawn split, one without them as a map.
  if (!saysHours && (!placed || section.variant === "card")) {
    return null;
  }
  const placeDrawing = saysHours ? "split" : "map";
  const drawn = placed ? placeDrawing : "card";
  return (
    <VisitSection
      {...common}
      variant={drawn}
      title={title(t(`console.shopPage.${VISIT_TITLES[drawn]}`))}
      areas={placed ? view.zones.map((zone) => zone.name) : undefined}
      areasLabel={t("console.shopPage.zones")}
      hours={view.hours.days}
      today={view.hours.today}
      status={view.hours.status}
      hoursLabel={t("console.shopPage.hours")}
      phone={
        section.settings.showPhone && contact?.phone && contact.phoneHref
          ? { href: contact.phoneHref, label: contact.phone }
          : undefined
      }
      map={mapped}
    />
  );
}

function storySection({ section, c }: Args<"story">): ReactNode {
  const { view, t, text, contact } = c;
  const title = (fallback: string) => c.titleOf(section, fallback);
  const common = commonOf(section);
  const body = text(section.settings.body) ?? view.about?.text;
  if (!body) {
    return null;
  }
  const actions = contact ? (
    <>
      {contact.phone && contact.phoneHref ? (
        <ButtonLink href={contact.phoneHref} variant="secondary" size="md">
          {t("console.shopPage.call")} · {contact.phone}
        </ButtonLink>
      ) : null}
      {contact.email ? (
        <ButtonLink href={`mailto:${contact.email}`} variant="ghost" size="md">
          {t("console.shopPage.write")}
        </ButtonLink>
      ) : null}
    </>
  ) : undefined;
  return (
    <StorySection
      {...common}
      variant={section.variant}
      title={title(t("console.shopPage.about"))}
      body={body}
      owner={view.about ? { name: view.about.name } : undefined}
      actions={actions}
    />
  );
}

function policiesSection({ section, c }: Args<"policies">): ReactNode {
  const { view, t } = c;
  const steps =
    section.variant === "steps" ? view.steps.map((s) => ({ id: s.id, title: s.title, details: s.text })) : [];
  const byId = Object.fromEntries(view.policies.map((p) => [p.id, p]));
  const map = { cancellation: "cancellation", prices: "taxes", "booking-window": "horizon" } as const;
  const items = section.settings.show.flatMap((k) =>
    byId[map[k]] ? [{ id: map[k], term: byId[map[k]]!.term, details: byId[map[k]]!.value }] : [],
  );
  return (
    <PoliciesSection
      {...commonOf(section)}
      variant={section.variant}
      title={c.titleOf(section, t(steps.length ? "console.shopPage.steps.title" : "console.shopPage.good"))}
      steps={steps}
      items={items}
    />
  );
}

const wallNotes = (pieces: readonly { kind: string; id: string; text?: string; signature?: string }[]) =>
  pieces.flatMap((p) =>
    p.kind === "note" ? [{ id: p.id, text: p.text ?? "", signature: p.signature || undefined }] : [],
  );

function galleryLead(view: StorefrontView, variant: string, t: Ctx["t"]): string | undefined {
  if (variant === "wall") {
    return t("console.shopPage.wallLead");
  }
  return view.galleryIllustrative ? t("console.shopPage.galleryIllustrativeNote") : undefined;
}

function galleryLabel(view: StorefrontView, variant: string, t: Ctx["t"]): string {
  return view.galleryIllustrative && variant !== "wall"
    ? t("console.shopPage.galleryIllustrativeLabel")
    : t("console.shopPage.galleryLabel", { shop: view.name });
}

/**
 * The mosaic is the package's `ShopGallery` (folioviv#481): a bento on a desktop, a snap strip on a phone, the lightbox a lazy chunk opened by a tile (no script before). Every tile has a fixed ratio
 * (CLS 0); the `srcset` is the photo's width variants when it has some (`coverSrcSet`), else the file as it is.
 */
function mosaicSection({
  section,
  c,
  common,
  label,
  lead,
}: Args<"gallery"> & { common: ReturnType<typeof commonOf>; label: string; lead: string | undefined }): ReactNode {
  const photos = (c.plan.sections[section.key] ?? []).map((p) => ({
    id: p.id,
    src: p.src,
    alt: p.alt,
    srcSet: coverSrcSet(p.src),
  }));
  return (
    <ShopSection {...common} title={c.titleOf(section, label)} lead={lead} data-variant="mosaic">
      <ShopMosaic photos={photos} label={label} locale={c.locale} />
    </ShopSection>
  );
}

function gallerySection({ section, c }: Args<"gallery">): ReactNode {
  const { view, t, text, plan, community } = c;
  const title = (fallback: string) => c.titleOf(section, fallback);
  const lead = text(section.text?.lead);
  const common = commonOf(section);
  const photos = (plan.sections[section.key] ?? []).map((p) => ({
    id: p.id,
    photo: { src: p.src, alt: p.alt },
    caption: p.caption,
    video: p.video,
  }));
  const pieces = section.variant === "wall" ? (community?.wall?.pieces ?? []) : [];
  const notes = wallNotes(pieces);
  if (!photos.length && !notes.length) {
    return null;
  }
  const label = galleryLabel(view, section.variant, t);
  if (section.variant === "mosaic") {
    return mosaicSection({ section, c, common, label, lead: lead ?? galleryLead(view, section.variant, t) });
  }
  return (
    <GallerySection
      {...common}
      variant={section.variant}
      photos={photos}
      notes={notes}
      sign={pieces.find((p) => p.kind === "sign")?.text || undefined}
      texture={community?.wall?.texture ?? section.settings.texture}
      title={title(section.variant === "wall" ? t("console.shopPage.wallTitle") : label)}
      lead={lead ?? galleryLead(view, section.variant, t)}
      label={label}
    />
  );
}

const shortsOf = (community: Ctx["community"], claim: Ctx["claim"]) =>
  (community?.elsewhere ?? []).flatMap((v) =>
    v.platform && v.externalUrl
      ? [{ id: v.id, platform: v.platform, url: v.externalUrl, title: v.title, poster: claim(v.poster) }]
      : [],
  );

function videoSection({ section, c }: Args<"video">): ReactNode {
  const { view, t, text, claim, community, playLabels, notice } = c;
  const title = (fallback: string) => c.titleOf(section, fallback);
  const lead = text(section.text?.lead);
  const common = commonOf(section);
  if (section.variant === "tv") {
    const playlist = (community?.playlist ?? []).map((v) => ({
      id: v.id,
      title: v.title || t("console.shopPage.tvTitle", { shop: view.name }),
      src: v.mp4 ?? v.webm ?? undefined,
      poster: claim(v.poster),
      platform: v.platform ?? undefined,
      url: v.externalUrl ?? undefined,
    }));
    if (!playlist.length) {
      return null;
    }
    return (
      <ShopVideoLazy
        {...common}
        title={title(t("console.shopPage.reelsTitle"))}
        lead={lead}
        playlist={playlist}
        transition={community?.transition ?? "channel"}
        label={t("console.shopPage.tvTitle", { shop: view.name })}
        channel={t("console.shopPage.tvChannel")}
        labels={tvLabels(t)}
        playLabels={playLabels}
        notice={notice}
      />
    );
  }
  const reels = shortsOf(community, claim);
  if (!reels.length) {
    return null;
  }
  return (
    <VideoSection
      {...common}
      variant="shorts"
      title={title(t("console.shopPage.reelsTitle"))}
      lead={lead}
      reels={reels}
      playLabels={playLabels}
      notice={notice}
    />
  );
}

/** The television's controls in the page's language (the library's English by default). */
const tvLabels = (t: Ctx["t"]) => ({
  play: t("console.shopPage.tvLabels.play"),
  pause: t("console.shopPage.tvLabels.pause"),
  next: t("console.shopPage.tvLabels.next"),
  previous: t("console.shopPage.tvLabels.previous"),
  soundOff: t("console.shopPage.tvLabels.soundOff"),
  soundOn: t("console.shopPage.tvLabels.soundOn"),
  captions: t("console.shopPage.tvLabels.captions"),
  seek: t("console.shopPage.tvLabels.seek"),
  nowPlaying: t("console.shopPage.tvLabels.nowPlaying"),
});

function socialSection({ section, c }: Args<"social">): ReactNode {
  const { t, community, playLabels, notice, platformName } = c;
  const title = (fallback: string) => c.titleOf(section, fallback);
  const common = commonOf(section);
  const links = section.blocks?.length
    ? section.blocks.map((b) => ({ id: b.key, platform: b.settings.platform, url: b.settings.url }))
    : (community?.links ?? []).flatMap((l) =>
        isPlatform(l.platform) ? [{ id: l.platform, platform: l.platform, url: l.url }] : [],
      );
  return (
    <SocialSection
      {...common}
      variant={section.variant}
      title={title(t("console.shopPage.socialTitle"))}
      links={links}
      labels={Object.fromEntries(PLATFORMS.map((p) => [p, platformName(p)]))}
      playLabels={playLabels}
      notice={notice}
    />
  );
}

function bulletinSection({ section, c }: Args<"bulletin">): ReactNode {
  const { t, community, today } = c;
  const title = (fallback: string) => c.titleOf(section, fallback);
  const common = commonOf(section);
  const flyers = (community?.flyers ?? []).map((f) => ({
    id: f.id,
    text: f.until ? `${f.text} - ${f.until}` : f.text,
  }));
  return flyers.length ? (
    <BulletinSection
      {...common}
      variant={section.variant}
      flyers={flyers}
      today={today}
      title={title(t("console.shopPage.announcementsTitle"))}
    />
  ) : null;
}

function reviewsSection({ section, c }: Args<"reviews">): ReactNode {
  const { view, t, community } = c;
  const title = (fallback: string) => c.titleOf(section, fallback);
  return community?.reviews ? (
    <ShopReviews
      variant={section.variant}
      count={section.settings.count}
      title={title(t("console.shopPage.reviewsTitle"))}
      reviews={community.reviews}
      starText={t("console.shopPage.reviewStars", { stars: "{stars}", count: "{count}" })}
      replyLabel={t("console.shopPage.reviewReply")}
      ownerName={view.about?.name ?? view.name}
    />
  ) : null;
}

function faqSection({ section, c }: Args<"faq">): ReactNode {
  const { t, text } = c;
  const title = (fallback: string) => c.titleOf(section, fallback);
  const common = commonOf(section);
  const questions = (section.blocks ?? []).flatMap((b) => {
    const q = text(b.settings.question);
    const a = text(b.settings.answer);
    return q && a ? [{ id: b.key, question: q, answer: a }] : [];
  });
  return <FaqSection {...common} title={title(t("console.shopPage.faqTitle"))} questions={questions} />;
}

/** Whether a visit section has a place to say: a point on the map, or the names of the areas served. The card says the hours only. */
const saysPlace = (section: Args<"visit">["section"], view: StorefrontView): boolean =>
  section.variant !== "card" && (view.map !== null || view.zones.length > 0);

/**
 * The one section that says the hours, whatever the sections: the first made for them (a menu of services that asks for them, a visit card),
 * else the first visit section (a place is drawn split to say them). Both `servicesSection` and `visitSection` read this answer. Services say
 * them beside the price list only: the library's other drawings have no such place, and a list with no service is not drawn. None: a base
 * page says them in its booking card, and before its closing call on a phone.
 */
function hoursKeyOf(sections: readonly Section[], view: StorefrontView): string | undefined {
  const own = sections.find((s) =>
    s.type === "services"
      ? s.variant === "menu" && s.settings.aside === "hours" && servicesOf(s, view).length > 0
      : s.type === "visit" && s.variant === "card",
  );
  const visits = sections.filter((s) => s.type === "visit");
  // A split (or a visit with no place) already draws them: keep it before taking a lone map, which is then drawn split.
  const drawsThem = visits.find((s) => s.variant === "split" || !saysPlace(s, view));
  return (own ?? drawsThem ?? visits[0])?.key;
}

/** One renderer per section type of the document; a type with no renderer draws nothing. */
const SECTIONS: Partial<Record<Section["type"], (args: { section: never; c: Ctx }) => ReactNode>> = {
  hero: heroSection as never,
  services: servicesSection as never,
  booking: bookingSection as never,
  team: teamSection as never,
  visit: visitSection as never,
  story: storySection as never,
  policies: policiesSection as never,
  gallery: gallerySection as never,
  video: videoSection as never,
  social: socialSection as never,
  bulletin: bulletinSection as never,
  reviews: reviewsSection as never,
  faq: faqSection as never,
};
const renderSection = (section: Section, c: Ctx): ReactNode =>
  SECTIONS[section.type]?.({ section: section as never, c }) ?? null;

/** The week before the closing call of a base page whose sections do not say it; from 64 rem the booking card does, and this is not drawn. */
const hoursBefore = (section: Section, { view, t, hoursKey }: Ctx): ReactNode =>
  !hoursKey && section.type === "booking" && section.variant === "next" ? (
    <HoursSection title={t("console.shopPage.hours")} days={view.hours.days} today={view.hours.today} />
  ) : null;

/** What a client needs to act, beside a base page on a wide screen: when, how much, book, call, the cancellation rule. */
function bookingCard({ view, t, nextTime, contact, hoursKey }: Ctx): ReactNode {
  const price = view.answers.find((answer) => answer.id === "price");
  return (
    <BookingCard
      label={t("console.shopPage.bookAt", { shop: view.name })}
      nextTime={nextTime?.label}
      nextTimeLabel={t("console.shopPage.nextFreeTime")}
      price={price ? [price.value, price.details].filter(Boolean).join(" · ") : undefined}
      href={view.bookHref}
      actionLabel={t("console.shopPage.book")}
      phone={
        contact?.phone && contact.phoneHref
          ? { href: contact.phoneHref, label: `${t("console.shopPage.call")} ${contact.phone}` }
          : undefined
      }
      hours={hoursKey ? undefined : view.hours.days}
      hoursLabel={t("console.shopPage.hours")}
      today={view.hours.today}
      status={view.hours.status}
      note={view.bookingNote}
      linkAs={Link}
    />
  );
}

type HeroVariant = Args<"hero">["section"]["variant"];

/** Asks for the hero's cover before anything else: it is the page's largest picture. */
function preloadCover(cover: PhotoPool["cover"], heroVariant: HeroVariant | undefined): void {
  // The LCP: the hero's cover is asked for first, with a high priority.
  // The exact `srcset` candidate the hero's <img> will pick: same set, same sizes (a mismatch would download the cover twice).
  if (!cover) {
    return;
  }
  const srcSet = coverSrcSet(cover.src);
  const phone = coverPhoneSet(cover.src);
  const poster = heroVariant === "poster" || heroVariant === "tv" || heroVariant === undefined;
  if (poster && phone) {
    // The poster hero swaps its source on a phone: ask for that candidate there, the full file elsewhere.
    preload(cover.src, {
      as: "image",
      fetchPriority: "high",
      imageSrcSet: phone,
      imageSizes: "100vw",
      media: PHONE_MEDIA,
    });
    preload(cover.src, { as: "image", fetchPriority: "high", media: `not ${PHONE_MEDIA}` });
  } else {
    preload(cover.src, {
      as: "image",
      fetchPriority: "high",
      ...(srcSet ? { imageSrcSet: srcSet, imageSizes: coverSizes(heroVariant) } : {}),
    });
  }
}

/**
 * A shop's public page, drawn from its DOCUMENT (folioviv#401): `ShopFrame` and the `@krizaka/ui/shop/*` sections, in the document's order. The data (services, times,
 * team, hours, reviews) is the page's view, resolved by `buildStorefront`; the document says which sections, which variants and which settings. A section with nothing
 * to show is not drawn. The cover is the LCP (preloaded, a fixed ratio in the hero); every photo appears once (`planPhotos`); embeds stay behind their facade.
 */
export function ShopPageView({ page, view, locale, accent, paper, today, nextTime }: Readonly<ShopPageViewProps>) {
  const t = translator(locale);
  const community = view.community;
  const shown = page.sections.filter((s) => !s.disabled);
  const heroVariant = shown.find((s) => s.type === "hero")?.variant;
  const identity = heroVariant === "identity";
  const pool: PhotoPool = {
    // A trade's proposed picture is not the shop's: the hero that needs no photo draws the shop's initials instead.
    cover: identity && view.coverIllustrative ? null : view.cover,
    gallery: view.gallery.map((g) => ({ id: g.id, src: g.src, alt: g.alt, caption: g.caption, video: g.video })),
    wall: (community?.wall?.pieces ?? []).flatMap((p) =>
      p.kind === "polaroid" && p.imageUrl ? [{ id: p.id, src: p.imageUrl, alt: p.alt, caption: p.caption }] : [],
    ),
  };
  const plan = planPhotos(page, pool);
  const claim = photoLedger(plan);
  preloadCover(plan.cover, heroVariant);

  const text: Ctx["text"] = (value) => (value ? value[locale] || value.fr || value.en || undefined : undefined);
  const platformName = (p: Platform) => t(`console.shopPage.platform.${p}`);
  const ctx: Ctx = {
    view,
    t,
    text,
    titleOf: (section, fallback) => text(section.text?.title) ?? fallback,
    plan,
    claim,
    contact: view.contact,
    community,
    today,
    nextTime,
    playLabels: Object.fromEntries(
      PLATFORMS.map((p) => [p, t("console.shopPage.facadePlay", { platform: platformName(p) })]),
    ) as Record<Platform, string>,
    notice: t("console.shopPage.facadeNotice", { platform: PLATFORMS.map(platformName).join(" · ") }),
    platformName,
    locale,
    hoursKey: hoursKeyOf(shown, view),
  };

  const accentOf = { ...(accent ? { accent } : {}), ...(paper ? { paper } : {}) };
  return (
    <ShopFrame
      preset={page.preset.id}
      density={page.density}
      {...accentOf}
      aside={identity ? bookingCard(ctx) : undefined}
      data-testid="shop-page"
    >
      {paper === "kraft" ? <PaperGrain /> : null}
      <MapSetup />
      {shown.map((s) => (
        <Fragment key={s.key}>
          {hoursBefore(s, ctx)}
          {renderSection(s, ctx)}
        </Fragment>
      ))}
    </ShopFrame>
  );
}
