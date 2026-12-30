import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

import { SHOP_TYPES, starterFor } from "@folioviv/core";
import { type PublicShop, type ShopPageConfig } from "@folioviv/db";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { buildStorefront } from "@/lib/storefront";
import en from "@/messages/en.json";
import fr from "@/messages/fr.json";

import { ShopBar } from "./ShopBar";
import { ShopPageView } from "./ShopPageView";
import { Storefront } from "./test-storefront";

const TZ = "America/Toronto";
const NOW = new Date("2026-10-19T10:30:00-04:00"); // Monday, 10:30 in Montréal

/** A hair salon: the page must be made of the salon's data — no dog walker's words, no map, no gallery, no bio. */
const salon: PublicShop = {
  shop: {
    id: "s",
    name: "Salon Laurier",
    slug: "salon-laurier",
    timezone: TZ,
    registrant: true,
    taglineFr: null,
    taglineEn: "Cuts and colour, by appointment.",
    area: null,
    bioFr: null,
    bioEn: null,
    publicPhone: null,
    publicEmail: null,
    seatUnitFr: null,
    seatUnitEn: null,
    businessType: "professional",
    showcase: false,
    ownerName: "Julie",
  },
  zones: [],
  services: [
    {
      id: "cut",
      nameFr: "Coupe",
      nameEn: "Haircut",
      durationMinutes: 45,
      priceCents: 4_500,
      capacity: 1,
      descriptionFr: null,
      descriptionEn: "A cut and a blow-dry.",
      includedFr: [],
      includedEn: ["Shampoo"],
      priceVaries: false,
    },
    {
      id: "colour",
      nameFr: "Coloration",
      nameEn: "Colour",
      durationMinutes: 90,
      priceCents: 9_500,
      capacity: 1,
      descriptionFr: null,
      descriptionEn: null,
      includedFr: [],
      includedEn: [],
      priceVaries: true,
    },
  ],
  windows: [2, 3, 4, 5, 6].map((weekday) => ({ weekday, startsAt: "10:00", endsAt: "18:00" })),
  daysOff: [],
  rules: { cancellationHours: 48, bookingHorizonDays: 30 },
  media: { cover: null, gallery: [] },
  team: [],
  popularServiceId: null,
  languages: { source: "fr", enabled: ["fr", "en"] },
  translations: [],
};

/** A dog walker with everything filled in. */
const walker: PublicShop = {
  shop: {
    id: "w",
    name: "Pattes de Saint-Henri",
    slug: "pattes",
    timezone: TZ,
    registrant: true,
    taglineFr: "Des promenades de quartier.",
    taglineEn: "Neighbourhood dog walks.",
    area: "Saint-Henri, Montréal",
    bioFr: "Je m'appelle Léa.",
    bioEn: "I'm Léa.",
    publicPhone: "514-555-0100",
    publicEmail: "bonjour@pattes.example",
    seatUnitFr: "chiens",
    seatUnitEn: "dogs",
    businessType: "pets",
    showcase: false,
    ownerName: "Léa",
  },
  zones: [
    { id: "z1", name: "Saint-Henri", lat: 45.4786, lng: -73.5878 },
    { id: "z2", name: "Griffintown", lat: 45.4935, lng: -73.561 },
  ],
  services: [
    {
      id: "solo",
      nameFr: "Promenade solo 30 min",
      nameEn: "Solo walk 30 min",
      durationMinutes: 30,
      priceCents: 2_200,
      capacity: 1,
      descriptionFr: "Un chien, une marcheuse.",
      descriptionEn: "One dog.",
      includedFr: ["Eau fraîche"],
      includedEn: [],
      priceVaries: false,
    },
    {
      id: "group",
      nameFr: "Promenade en groupe 60 min",
      nameEn: "Group walk 60 min",
      durationMinutes: 60,
      priceCents: 2_200,
      capacity: 5,
      descriptionFr: null,
      descriptionEn: null,
      includedFr: [],
      includedEn: [],
      priceVaries: false,
    },
  ],
  windows: [1, 2, 3, 4, 5].map((weekday) => ({ weekday, startsAt: "08:00", endsAt: "17:00" })),
  daysOff: [],
  rules: { cancellationHours: 24, bookingHorizonDays: 60 },
  media: {
    cover: {
      id: "c",
      url: "https://cdn.test/cover.webp",
      webmUrl: null,
      mp4Url: null,
      altFr: "Montréal en automne.",
      altEn: "Autumn.",
      captionFr: null,
      captionEn: null,
      wide: true,
    },
    gallery: [
      {
        id: "g",
        url: "https://cdn.test/g.jpg",
        webmUrl: null,
        mp4Url: null,
        altFr: "Le rapport.",
        altEn: "The report.",
        captionFr: "Après la sortie",
        captionEn: "After",
        wide: false,
      },
    ],
  },
  team: [],
  popularServiceId: "group",
  languages: { source: "fr", enabled: ["fr", "en"] },
  translations: [],
};

const render = (page: PublicShop, locale: "fr" | "en") => {
  return renderToStaticMarkup(<Storefront locale={locale} view={buildStorefront({ page, locale, now: NOW })} />);
};

describe("the storefront renders from the shop's data — a hair salon", () => {
  const html = render(salon, "en");
  it("shows its name as the h1, its promise, its services as cards with duration, price and inclusions", () => {
    expect(html).toContain("<h1");
    expect(html).toContain("Salon Laurier");
    expect(html).toContain("Cuts and colour, by appointment.");
    expect(html).toContain("Haircut");
    expect(html).toContain("A cut and a blow-dry.");
    expect(html).toContain("$45.00");
    expect(html).toContain("45 min");
    expect(html).toContain("Shampoo");
  });
  it("says « From » on the colour, whose price varies, and no Popular tag", () => {
    expect(html).toContain("From");
    expect(html).not.toContain("Popular");
  });
  it("says it is closed on a Monday and when it opens, and lists the week in a disclosure", () => {
    expect(html).toContain("Closed");
    expect(html).toContain("opens tomorrow at 10 am");
    expect(html).toContain("<details");
    expect(html).toContain("Tuesday");
  });
  it("opens each service on its own page (the times come one step later)", () => {
    expect(html).toContain('href="/en/s/salon-laurier/service/cut"');
    expect(html).not.toContain("#reserver");
  });
  it("leaves out what the salon does not have: no map, no areas, no gallery, no bio, no contact — and no dog walker's word", () => {
    expect(html).not.toContain('id="s_zones"');
    expect(html).not.toContain('id="s_gallery"');
    expect(html).not.toContain("Who you will meet");
    expect(html).not.toContain("tel:");
    expect(html.toLowerCase()).not.toMatch(/\bdogs?\b|chien|walk|promenade/);
  });
  it("states the salon's own rules and keeps the sticky action for a phone", () => {
    expect(html).toContain("Free until 48 h before the visit.");
    expect(html).toContain("Up to 30 days ahead.");
    expect(html).toContain("sticky bottom-0");
  });
});

describe("the hours of a shop with no area on a map (krizaka-internal#8353)", () => {
  const view = buildStorefront({ page: salon, locale: "en", now: NOW });
  type Page = Parameters<typeof ShopPageView>[0]["page"];
  type Services = Extract<Page["sections"][number], { type: "services" }>;
  const draw = (page: Page) =>
    renderToStaticMarkup(<ShopPageView page={page} view={view} locale="en" today="2026-10-19" />);
  /** How many times the page's own sections draw the week; the booking card beside them is counted apart. */
  const [weeks, cardWeeks] = [0, 1].map(
    (part) => (page: Page) => (draw(page).split("kz-shop-beside")[part] ?? "").split(">Tuesday<").length - 1,
  ) as [(page: Page) => number, (page: Page) => number];
  const services = (
    aside: "hours" | "none",
    variant: Services["variant"] = "menu",
    settings: Partial<Services["settings"]> = {},
  ): Services => ({
    key: "s_services",
    type: "services",
    variant,
    settings: { source: "all", groupBy: "none", columns: 1, aside, ...settings },
  });
  const visit = (variant: "card" | "map" | "split", key = "s_visit"): Page["sections"][number] => ({
    key,
    type: "visit",
    variant,
    settings: { showPhone: true },
  });
  const page = (...sections: Page["sections"]): Page => ({ ...starterFor("salon"), sections });

  it.each(SHOP_TYPES)("are drawn once on the page of a %s shop that never saved one", (trade) => {
    const starter = starterFor(trade);
    expect(weeks(starter)).toBe(1);
    // The card says the week only where no section does: the one before the closing call is a phone's.
    expect(cardWeeks(starter)).toBe(starter.sections.some((s) => s.type === "visit") ? 0 : 1);
  });
  it.each(["map", "split"] as const)("come as a card in place of a %s with no place to draw", (variant) => {
    expect(weeks(page(services("none"), visit(variant)))).toBe(1);
  });
  it("are not drawn twice when another section already says them", () => {
    expect(weeks(page(services("hours"), visit("split")))).toBe(1);
    expect(weeks(page(visit("map", "s_zones"), visit("card")))).toBe(1);
    expect(weeks(page(visit("map", "s_zones"), visit("split")))).toBe(1);
  });
  it("are still drawn when the section that says them is hidden", () => {
    expect(weeks(page({ ...services("hours"), disabled: true }, visit("split")))).toBe(1);
  });
  it.each(["cards", "index", "carousel"] as const)(
    "are still drawn when the services are drawn as %s, which has no place beside the list",
    (variant) => {
      expect(weeks(page(services("hours", variant), visit("split")))).toBe(1);
    },
  );
  it("are still drawn when the services that should say them show no service", () => {
    expect(weeks(page(services("hours", "menu", { source: "pick" }), visit("split")))).toBe(1);
  });

  describe("of a shop with an area (krizaka-internal#8538)", () => {
    const areaView = buildStorefront({ page: walker, locale: "en", now: NOW });
    const weeksWithArea = (p: Page) =>
      (
        renderToStaticMarkup(<ShopPageView page={p} view={areaView} locale="en" today="2026-10-19" />).split(
          "kz-shop-beside",
        )[0] ?? ""
      ).split(">Tuesday<").length - 1;
    const pageOf = (...sections: Page["sections"]): Page => ({ ...starterFor("salon"), sections });
    const priceList = (key: string): Services => ({ ...services("hours"), key });

    it("says the hours once with two price lists", () => {
      expect(weeksWithArea(pageOf(priceList("s_a"), priceList("s_b")))).toBe(1);
      expect(weeksWithArea(pageOf(priceList("s_a"), priceList("s_b"), visit("map")))).toBe(1);
    });
    it("says the hours once beside a visit section", () => {
      expect(weeksWithArea(pageOf(visit("map")))).toBe(1);
      for (const variant of ["card", "map", "split"] as const) {
        expect(weeksWithArea(pageOf(priceList("s_a"), visit(variant)))).toBe(1);
        expect(weeksWithArea(pageOf(visit(variant), priceList("s_a")))).toBe(1);
      }
    });
    it("says the hours once on every starter with an area", () => {
      for (const trade of SHOP_TYPES) {
        expect(weeksWithArea(starterFor(trade))).toBe(1);
      }
    });
    it("keeps the hours of a page that said them once", () => {
      expect(weeksWithArea(pageOf(visit("split")))).toBe(1);
      expect(weeksWithArea(pageOf(visit("card")))).toBe(1);
      expect(weeksWithArea(pageOf(priceList("s_a")))).toBe(1);
    });
    it("keeps a split where the owner put it beside a map", () => {
      const html = renderToStaticMarkup(
        <ShopPageView
          page={pageOf(visit("map", "s_zones"), visit("split"))}
          view={areaView}
          locale="en"
          today="2026-10-19"
        />,
      );
      const section = (key: string) => html.split(`data-shop-key="${key}"`)[1]?.split("data-shop-key=")[0] ?? "";
      expect(weeksWithArea(pageOf(visit("map", "s_zones"), visit("split")))).toBe(1);
      expect(section("s_visit")).toContain(">Tuesday<");
      expect(section("s_zones")).not.toContain(">Tuesday<");
    });
  });

  it("the price list says what a service includes when the owner asks for it, and only then", () => {
    expect(draw(page(services("none", "menu", { included: true })))).toContain("Shampoo");
    expect(draw(page(services("none", "menu", { included: false })))).not.toContain("Shampoo");
  });
});

describe("a page whose shop gives no contact", () => {
  const shop = { ...walker.shop, publicPhone: null, publicEmail: null };
  /** A line or a link with nothing in it, or a link that leads nowhere. */
  const BROKEN = /<(p|a|li|dd|dt|h[1-6])(?: [^>]*)?>\s*<\/\1>|href="(?:#|tel:|mailto:|tel:\+)?"/;

  it.each(["fr", "en"] as const)("in %s, renders with no empty line and no broken link", (locale) => {
    const without = render({ ...walker, shop }, locale);
    const contacts = /tel:|mailto:|514-555-0100|bonjour@pattes\.example/;
    expect(render(walker, locale)).toMatch(contacts);
    expect(without).not.toMatch(contacts);
    expect(without).not.toMatch(BROKEN);
    expect(without, "the biography keeps its place").toContain(locale === "fr" ? "Léa" : "Saint-Henri");
  });
});

describe("the storefront renders from the shop's data — a dog walker, in French", () => {
  const html = render(walker, "fr");
  it("uses its cover, its locality, its areas on a map, its bio and its phone", () => {
    expect(html).toContain("https://cdn.test/cover.webp");
    expect(html).toContain("Saint-Henri, Montréal");
    expect(html).toContain('id="s_zones"');
    expect(html).toContain("Carte des secteurs desservis"); // the map's name, for a screen reader
    expect(html).toContain("Voir la carte"); // the button that opens it
    expect(html).toContain("Services et prix");
    expect(html).toContain("Je m&#x27;appelle Léa.");
    expect(html).toContain('href="tel:+15145550100"');
  });

  describe("configured shop page sections", () => {
    it("uses the owner's order and hides owner-disabled or administrator-disabled sections", () => {
      const page = {
        ...walker,
        pageConfig: {
          sections: [
            { id: "wall", visible: true },
            { id: "gallery", visible: true },
            { id: "services", visible: false },
            { id: "team", visible: true },
            { id: "hours", visible: true },
            { id: "zones", visible: true },
            { id: "reels", visible: true },
            { id: "announcements", visible: true },
            { id: "reviews", visible: true },
            { id: "follow", visible: true },
          ] satisfies ShopPageConfig["sections"],
          logoUrl: "https://cdn.test/brand/logo.webp",
        },
      };
      const view = buildStorefront({ page, locale: "en", now: NOW, enabledUpcomingSections: { wall: true } });
      const html = renderToStaticMarkup(<Storefront locale="en" view={view} />);
      expect(html).not.toContain('id="s_wall"');
      expect(html).toContain("https://cdn.test/brand/logo.webp");
      expect(html).not.toContain('id="s_services"');
      expect(html).not.toContain('id="s_reels"');
      expect(html).not.toContain("This section is being prepared.");
    });
  });
  it("tags the popular service, names the capacity in the shop's unit, and says it is open now", () => {
    expect(html).toContain("Populaire");
    expect(html).toContain("Jusqu&#x27;à 5 chiens");
    expect(html).toContain("Ouvert maintenant");
  });
  it("opens the service's page with the area kept in the address", () => {
    expect(html).toContain("/fr/s/pattes/service/group?zone=z1");
  });
  it("has its gallery", () => {
    expect(html).toContain('id="s_gallery"');
    expect(html).toContain("Après la sortie");
  });
});

describe("what is drawn above a shop (krizaka-internal#8241)", () => {
  const above = (slug: string, locale: "fr" | "en", showcase = true) =>
    renderToStaticMarkup(
      <ShopBar
        shop={{ slug, showcase }}
        locale={locale}
        contentLocale={locale}
        path={`/${locale}/s/${slug}`}
        languages={["fr", "en"]}
      />,
    );
  it("is one line on a demo shop, in both languages, with no other look to choose", () => {
    expect(above("pattes-saint-henri", "fr")).toContain("Boutique de démonstration. Commerce et personnes fictifs.");
    expect(above("ferland-conseil", "en")).toContain("Demo shop. The business and people are fictional.");
    for (const html of [above("pattes-saint-henri", "fr"), render(walker, "fr")]) {
      expect(html).not.toContain("data-demo-looks");
      expect(html).not.toContain("Voir autrement");
    }
  });
  it("signs the page and offers its languages, with no way to sign in to Folioviv", () => {
    const html = above("salon-laurier", "fr");
    expect(html).toContain('href="/fr"');
    expect(html).toContain('aria-label="Langue: Français"');
    expect(html).not.toMatch(/sign-in|sign-up|Connexion/);
  });
  it("says nothing of a demo on a real shop, on one that took a demo's address, nor on a showcase shop that is not a demo", () => {
    expect(above("salon-laurier", "fr", false)).not.toContain("fictifs");
    expect(above("encre-vive", "fr", false)).not.toContain("fictifs");
    expect(above("encre-vive", "fr", true)).toContain("fictifs");
    expect(above("salon-laurier", "fr", true)).not.toContain("fictifs");
  });
  it("leaves no word of the former look switch in the catalogues", () => {
    for (const messages of [en, fr]) expect(messages.console.shopPage).not.toHaveProperty("looks");
  });
});

describe("the base page of a shop (krizaka-internal#8249)", () => {
  const nextTime = { id: "n", label: "Demain 9 h", href: "/fr/s/pattes/service/solo" };
  type Page = Parameters<typeof ShopPageView>[0]["page"];
  const draw = (shop: PublicShop, document: Page, defaults?: Parameters<typeof buildStorefront>[0]["defaults"]) =>
    renderToStaticMarkup(
      <ShopPageView
        page={document}
        view={buildStorefront({ page: shop, locale: "fr", now: NOW, nextTime, defaults })}
        locale="fr"
        nextTime={nextTime}
        today="2026-10-19"
      />,
    );
  const html = draw(walker, starterFor("pets"));

  it("answers where, how much and when in the hero, and « Réserver » is the action the phone bar watches", () => {
    const hero = html.slice(html.indexOf("<header"), html.indexOf("</header>"));
    for (const said of ["Saint-Henri, Griffintown", "22", "Demain 9 h", "Ouvert maintenant", 'id="hero-book"']) {
      expect(hero).toContain(said);
    }
  });
  it("shows the shop's initials when it has no logo, never a default picture", () => {
    expect(html).toContain("data-mark");
    expect(html).not.toContain("defaults/");
    const own = { ...walker, pageConfig: { sections: [], logoUrl: "https://cdn.test/brand/logo.webp" } };
    expect(draw(own, starterFor("pets")).split("https://cdn.test/brand/logo.webp")).toHaveLength(2);
  });
  it("draws no proposed picture of the trade as the shop's cover", () => {
    const cover = { altKey: "defaultMedia.salon.cover", poster: "https://cdn.test/proposed.webp", webm: "", mp4: "" };
    const drawn = draw(salon, starterFor("salon"), { cover, gallery: [], service: [] } as never);
    expect(drawn).not.toContain("https://cdn.test/proposed.webp");
    expect(drawn).toContain('data-band="initials"');
  });
  it("names the areas in words, then says how it goes in three steps", () => {
    expect(html).toContain('aria-label="Secteurs desservis"');
    expect(html).toContain("Comment ça se passe");
    expect(html).toContain("Un rapport après la sortie");
  });
  it("gives the next free time in the closing call and in the card beside the page", () => {
    expect(html).toContain("Prochaine place : Demain 9 h");
    const card = html.split("kz-shop-beside")[1]!;
    for (const said of ["Demain 9 h", "Appeler 514-555-0100", "Annulation gratuite jusqu&#x27;à 24 h avant."]) {
      expect(card).toContain(said);
    }
  });
  it("draws a consultant's page with no map, no gallery and no default banner, and its free service as « Gratuit »", () => {
    const free = { ...salon.services[0]!, id: "first", nameFr: "Premier appel", priceCents: 0 };
    const page = { ...salon, services: [free, ...salon.services] };
    const drawn = draw(page, starterFor("consulting"));
    expect(drawn).not.toMatch(/data-variant="(map|split|tiles|mosaic|grid)"|defaults\//);
    expect(drawn.slice(drawn.indexOf("Premier appel"))).toMatch(/^[^$]*Gratuit/);
  });
  it("puts no card beside a page its owner published with a photo hero", () => {
    expect(render(walker, "fr")).not.toContain("kz-shop-beside");
  });
});

describe("the trade's proposed pictures on the public page (#267)", () => {
  const defaults = {
    cover: null,
    gallery: [1, 2].map((n) => ({
      id: `salon-gallery-${n}`,
      altKey: `defaultMedia.salon.gallery.${n}`,
      src: `https://cdn.test/g${n}.webp`,
      sources: [],
      width: 960,
      height: 720,
    })),
    service: [],
  };

  it("are headed as pictures of the trade with a note, never as « Photos de {shop} »", () => {
    const html = renderToStaticMarkup(
      <Storefront locale="fr" view={buildStorefront({ page: salon, locale: "fr", now: NOW, defaults })} />,
    );
    expect(html).toContain("Images du métier");
    expect(html).toContain("Images d&#x27;illustration, pas celles de cette boutique");
    expect(html).not.toContain("Photos de Salon Laurier");
    expect(html).toContain("https://cdn.test/g1.webp");
  });

  it("the shop's own photos keep their heading", () => {
    const html = renderToStaticMarkup(
      <Storefront locale="fr" view={buildStorefront({ page: walker, locale: "fr", now: NOW, defaults })} />,
    );
    expect(html).toContain("Photos de Pattes de Saint-Henri");
    expect(html).not.toContain("Images du métier");
  });
});

// folioviv#567: the « Open now » chip was green on the dark photo in the light theme, unreadable. The guard has two halves: the facts of a hero wear the
// `scrim` tone (never a theme-tinted one), and that tone reads at 4.5:1 (WCAG AA, small text) over the WORST photo, a white one, in both themes.
const tokens = readFileSync(createRequire(import.meta.url).resolve("@krizaka/tokens/tokens.css"), "utf8");
const luminance = (v: number) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const ratio = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

describe("the facts of a hero, drawn over the shop's photo (folioviv#567)", () => {
  it.each(["en", "fr"] as const)("wear the scrim tone, not a tinted one (%s)", (locale) => {
    const html = renderToStaticMarkup(
      <Storefront locale={locale} view={buildStorefront({ page: walker, locale, now: NOW })} />,
    );
    const hero = html.slice(0, html.indexOf("</section>")); // the facts are the badges of the first section
    const tones = [...hero.matchAll(/data-tone="([a-z]+)"/g)].map((m) => m[1]);
    expect(tones.length).toBeGreaterThan(0);
    expect(new Set(tones)).toEqual(new Set(["scrim"]));
  });

  it("the scrim keeps white text at 4.5:1 over a white photo, in the light and the dark theme alike", () => {
    const alpha = Number(/--kz-scrim:\s*hsl\(0 0% 0% \/ ([\d.]+)\)/.exec(tokens)?.[1]);
    const text = /--kz-text-on-media:\s*hsl\(0 0% 100%\)/.test(tokens);
    expect(alpha).toBeGreaterThan(0);
    expect(text, "the text on media is white").toBe(true);
    const worstBackdrop = 1 - alpha; // black at `alpha` over white: the lightest the veil can come out
    expect(ratio(1, luminance(worstBackdrop))).toBeGreaterThanOrEqual(4.5);
  });
});
