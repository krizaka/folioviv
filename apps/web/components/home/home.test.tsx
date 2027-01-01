// @vitest-environment jsdom
import { createRequire } from "node:module";

import { ThemeProvider } from "@krizaka/ui/theme";
import { act } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push() {}, replace() {}, refresh() {}, prefetch() {} }),
  usePathname: () => "/fr",
}));

import Home from "@/app/[locale]/page";
import { dayState, homeDemo, homeWeek } from "@/lib/home-demo";
import { homeWords } from "@/lib/home-page";

import { HeroNotice } from "./HeroNotice";
import { drawn, reducedMotion } from "./home-dom-kit";
import { HERO_PHOTO, STUDY_PHOTO } from "./home-pictures";
import { HomeDemo } from "./HomeDemo";
import { HomeWeek } from "./HomeWeek";

// Read by Node itself: Vite's browser transform turns the file addresses this config reads at load into web ones.
const { default: publicConfig } = createRequire(import.meta.url)("../../next.config.public.mjs") as {
  default: { env: { NEXT_PUBLIC_BUILD_TARGET: string }; turbopack: { resolveAlias: Record<string, string> } };
};

/** What a reader reads: the text of the page but its scripts, a space between two elements, the no-break characters plain, so an expected sentence is typed as it is read. */
const readable = (html: string) => {
  const { body } = new DOMParser().parseFromString(html, "text/html");
  body.querySelectorAll("script, style").forEach((el) => el.remove());
  const texts = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
  const said: string[] = [];
  while (texts.nextNode()) {
    said.push(texts.currentNode.textContent ?? "");
  }
  return said.join(" ").replaceAll("\u2060", "").replaceAll(/\s+/g, " ");
};

/** The page (krizaka-internal#8849), top to bottom, as it is read. */
const VALIDATED = {
  fr: [
    "Folioviv par Krizaka",
    "Théo donne son cours.",
    "Il a les mains prises.",
    "Maya a réservé",
    "Jeudi, 9 h · Cours privé",
    "Vos clients réservent seuls.",
    "Folioviv monte la page de votre commerce. Vos clients y choisissent une heure libre, sans vous appeler.",
    "Nous contacter",
    "Voir la démo",
    "En développement, sur invitation.",
    "Vous arrivez de nos films ? Filmer son cours est à venir, pas encore offert.",
    "Image de notre film « Presque. », générée par IA. Personnage fictif.",
    "Prenez une heure chez Théo.",
    "Vous êtes Sam, son élève. Touchez une heure libre et regardez-la arriver chez lui.",
    "Chez Sam",
    "Chez Théo",
    "La page de son commerce",
    "Le Jab, club de boxe",
    "Cours privé avec Théo, 1 h",
    "Six heures proposées, une déjà prise.",
    "Son agenda",
    "Jeudi, chez Théo",
    "Démonstration : ce club et ses clients sont fictifs.",
    "Aucun compte à créer. Votre client réserve dans le navigateur de son téléphone. Un code à 6 chiffres confirme son courriel.",
    "Jamais deux fois la même heure. Deux clients ne peuvent pas réserver la même heure avec la même personne.",
    "Fermé le dimanche ? Un geste.",
    "Touchez dimanche. Vous réglez vos heures une fois, et un jour fermé n’est plus proposé à vos clients.",
    "Horaire d’exemple : touchez un jour pour le fermer ou l’ouvrir.",
    "Chez votre client",
    "7 jours proposés cette semaine",
    "À venir",
    "À venir : filmer son cours.",
    "Nos films « Presque. » et « Tournez autour du geste. » montrent ce que nous allons construire : le coach filme son geste, Folioviv l’aide à en faire un cours. Ce n’est pas encore offert.",
    "Ça vous intéresse ? Dites-le-nous.",
    "Nous écrire",
    "Images de nos films, générées par IA. Histoire inventée, personnages fictifs.",
    "Ce qu’il ne fait pas.",
    "En validation par l’équipe Krizaka. Pas encore dans les stores.",
    "Ce n’est pas un constructeur de pages : vous partez d’un modèle et vous ordonnez ses sections.",
    "Il n’est pas fait pour les restaurants, les cafés, les bars et les boulangeries où l’on mange sur place.",
    "Comment vos clients prennent-ils rendez-vous aujourd’hui ?",
    "Racontez-le-nous en deux lignes. En développement, sur invitation.",
    "Nous contacter",
    "Sur invitation. Écrivez-nous.",
    "Cette page",
    "Éditeur",
    "Confidentialité",
  ],
  en: [
    "Folioviv by Krizaka",
    "Théo is teaching.",
    "His hands are full.",
    "Maya booked",
    "Thursday, 9 AM · Private lesson",
    "Your clients book on their own.",
    "Folioviv builds your business’s page. Your clients pick a free time there, without calling you.",
    "Contact us",
    "See the demo",
    "In development, by invitation.",
    "Coming from our films? Filming your class is planned, not offered yet.",
    "Image from our film “Almost.”, AI-generated. Fictional character.",
    "Book a time with Théo.",
    "You are Sam, his student. Tap a free time and watch it land in his schedule.",
    "Sam’s side",
    "Théo’s side",
    "His business’s page",
    "Le Jab, boxing club",
    "Private lesson with Théo, 1 h",
    "Six times offered, one already taken.",
    "His schedule",
    "Thursday, at Théo’s",
    "Demonstration: this club and its clients are fictional.",
    "No account to create. Your client books in their phone’s browser. A 6-digit code confirms their e-mail.",
    "Never the same time twice. Two clients cannot book the same time with the same person.",
    "Closed on Sundays? One tap.",
    "Tap Sunday. You set your hours once, and a closed day is no longer offered to your clients.",
    "Sample schedule: tap a day to close or open it.",
    "On your client’s side",
    "7 days offered this week",
    "Coming",
    "Coming: filming your class.",
    "Our films “Almost.” and “Tournez autour du geste.” show what we are going to build: the coach films a move, Folioviv helps turn it into a class. It is not offered yet.",
    "Interested? Tell us.",
    "Write to us",
    "Images from our films, AI-generated. Invented story, fictional characters.",
    "What it does not do.",
    "In validation by the Krizaka team. Not in the stores yet.",
    "It is not a page builder: you start from a template and you order its sections.",
    "It is not made for restaurants, cafés, bars and bakeries where people eat on site.",
    "How do your clients book an appointment today?",
    "Tell us in two lines. In development, by invitation.",
    "Contact us",
    "By invitation. Write to us.",
    "This page",
    "Publisher",
    "Privacy",
  ],
} as const;

const TITLE = { fr: "Vos clients réservent seuls.", en: "Your clients book on their own." } as const;
const LEAD = {
  fr: "Folioviv monte la page de votre commerce. Vos clients y choisissent une heure libre, sans vous appeler.",
  en: "Folioviv builds your business’s page. Your clients pick a free time there, without calling you.",
} as const;

/** What the page owes the reader about its pictures and its demonstration: fictional, generated, coming but not offered yet, and the apps not in the stores. */
const HONEST = {
  fr: [
    "Démonstration : ce club et ses clients sont fictifs.",
    "Image de notre film « Presque. », générée par IA. Personnage fictif.",
    "Images de nos films, générées par IA. Histoire inventée, personnages fictifs.",
    "À venir : filmer son cours.",
    "Ce n’est pas encore offert.",
    "En validation par l’équipe Krizaka. Pas encore dans les stores.",
  ],
  en: [
    "Demonstration: this club and its clients are fictional.",
    "Image from our film “Almost.”, AI-generated. Fictional character.",
    "Images from our films, AI-generated. Invented story, fictional characters.",
    "Coming: filming your class.",
    "It is not offered yet.",
    "In validation by the Krizaka team. Not in the stores yet.",
  ],
} as const;

const CLOSED = {
  fr: "En développement, sur invitation. Les inscriptions et la connexion sont fermées : elles ouvriront quand notre objectif sera atteint.",
  en: "In development, by invitation. Sign-up and sign-in are closed: they open when our goal is reached.",
} as const;

/** The same sentence where the team opens the accounts: sign-up is closed, sign-in is not (krizaka-internal#8487). */
const BY_TEAM = {
  fr: "En développement, sur invitation. Les inscriptions sont fermées : les comptes sont créés par notre équipe.",
  en: "In development, by invitation. Sign-up is closed: accounts are created by our team.",
} as const;
const SIGN_IN = { fr: "Se connecter", en: "Sign in" } as const;
const MENU = { fr: "Menu", en: "Menu" } as const;
const LOCALES = ["fr", "en"] as const;
type Page = typeof Home;

const html = async (locale: "en" | "fr", page: Page) =>
  renderToStaticMarkup(<ThemeProvider>{await page({ params: Promise.resolve({ locale }) })}</ThemeProvider>);
const both = async (page: Page) => ({ fr: await html("fr", page), en: await html("en", page) });

/** The home as the public export builds it: its own flag, and every module its config swaps. */
async function publicHome(): Promise<Page> {
  vi.stubEnv("NEXT_PUBLIC_BUILD_TARGET", publicConfig.env.NEXT_PUBLIC_BUILD_TARGET);
  vi.resetModules();
  const swaps = Object.entries(publicConfig.turbopack.resolveAlias);
  for (const [from, to] of swaps) {
    vi.doMock(from, () => import(/* @vite-ignore */ to.replace(/^\.\//, "@/")));
  }
  const page = (await import("@/app/[locale]/page")).default;
  for (const [from] of swaps) {
    vi.doUnmock(from);
  }
  vi.unstubAllEnvs();
  return page;
}

/** The addresses a page leads to. */
const hrefs = (page: string) =>
  new Set([...page.matchAll(/<a\b[^>]*?\bhref="([^"]*)"/g)].map(([, href]) => href!.replaceAll("&amp;", "&")));

/** The two places of the page that say who may come in: the first screen and the end. */
const access = (page: string) => {
  const [hero = "", rest = ""] = page.split("<main").at(-1)!.split("</header>");
  return [readable(hero), readable(rest.slice(rest.indexOf('id="contact"')))];
};

describe.each([
  ["on dev", Home, BY_TEAM, ["sign-in"]],
  ["in the public export", await publicHome(), CLOSED, []],
] as const)("the home, rendered %s (krizaka-internal#8075, #8487)", async (_where, page, state, doors) => {
  const pages = await both(page);

  it("the home says the validated page, section by section", () => {
    for (const locale of LOCALES) {
      const said = readable(pages[locale]);
      let from = 0;
      for (const sentence of VALIDATED[locale]) {
        const at = said.indexOf(sentence, from);
        expect(at, `${locale}: « ${sentence} » is not said after « ${said.slice(from - 60, from)} »`).toBeGreaterThan(
          -1,
        );
        from = at + sentence.length;
      }
    }
  });

  it("the home leads only where the reader may go, and links no code", () => {
    for (const locale of LOCALES) {
      const contact = `https://www.krizaka.com/${locale}/contact?topic=folioviv&source=home`;
      expect(hrefs(pages[locale])).toEqual(
        new Set([
          "#content",
          `/${locale}`,
          "#essayer",
          "#heures",
          "#demain",
          "#limites",
          contact,
          "https://www.krizaka.com",
          `/${locale}/privacy`,
          ...doors.map((door) => `/${locale}/${door}`),
        ]),
      );
    }
  });

  it("the home has one primary action, said on the first screen and held in reach: the same way in is quiet elsewhere", () => {
    for (const locale of LOCALES) {
      const [hero = "", rest = ""] = pages[locale].split("<main").at(-1)!.split("</header>");
      const [page = "", held = ""] = rest.split('class="fv-held"');
      expect(hero.match(/data-primary/g)).toHaveLength(1);
      expect(page.match(/data-primary/g)).toBeNull();
      expect(held.match(/data-primary/g)).toHaveLength(1);
    }
  });

  it("the home says who may come in, twice, and never the other build's sentence", () => {
    for (const locale of LOCALES) {
      const other = state === CLOSED ? BY_TEAM : CLOSED;
      for (const place of access(pages[locale])) {
        expect(place).toContain(state[locale]);
      }
      expect(readable(pages[locale]).split(state[locale])).toHaveLength(3);
      expect(readable(pages[locale])).not.toContain(other[locale]);
    }
  });

  it("the title and the lead are the validated ones", () => {
    for (const locale of LOCALES) {
      const { body } = new DOMParser().parseFromString(pages[locale], "text/html");
      expect(body.querySelectorAll("h1")).toHaveLength(1);
      expect(readable(body.querySelector("h1")!.outerHTML).trim()).toBe(TITLE[locale]);
      expect(readable(body.querySelector(".fv-lead")!.outerHTML).trim()).toBe(LEAD[locale]);
    }
  });

  it("the home shows two still photos of its own, described, and no film", () => {
    for (const locale of LOCALES) {
      const { body } = new DOMParser().parseFromString(pages[locale], "text/html");
      expect(body.querySelectorAll("video, audio, iframe, embed, object")).toHaveLength(0);
      const photos = [...body.querySelectorAll("main img")];
      expect(photos.map((img) => img.getAttribute("src"))).toEqual([HERO_PHOTO.fallback, STUDY_PHOTO.fallback]);
      for (const img of photos) {
        expect(img.getAttribute("src")).toMatch(/^\/home\/[a-z0-9-]+\.webp$/);
        expect(img.getAttribute("alt")!.length).toBeGreaterThan(20);
        expect(Number(img.getAttribute("width"))).toBeGreaterThan(0);
        expect(Number(img.getAttribute("height"))).toBeGreaterThan(0);
      }
      expect(photos[0]!.getAttribute("loading")).toBeNull(); // the first screen's photo is asked for at once
      expect(photos[1]!.getAttribute("loading")).toBe("lazy");
      const files = [...body.querySelectorAll("main source")].flatMap((s) => s.getAttribute("srcset")!.split(", "));
      expect(files.every((file) => /^\/home\/[a-z0-9-]+\.(avif|webp) \d+w$/.test(file))).toBe(true);
    }
  });

  it("the home says what is fictional, generated or only studied", () => {
    for (const locale of LOCALES) {
      const said = readable(pages[locale]);
      for (const sentence of HONEST[locale]) {
        expect(said, `${locale}: « ${sentence} »`).toContain(sentence);
      }
      expect([...hrefs(pages[locale])].filter((href) => /youtu|vimeo|\.mp4|film/i.test(href))).toEqual([]);
      // No price: no amount, no currency, no « per month ».
      expect(said).not.toMatch(/\d\s?\$|\$\s?\d|\bCAD\b|\bUSD\b|par mois|per month|\/\s?(mois|month)\b|tarif|pricing/i);
    }
  });

  // The founder validated the filmed class on 2027-01-01: it is to come, so nothing calls it an idea under study any more (krizaka-internal#8877).
  it("the filmed class is decided and not available yet", () => {
    const STUDIED = /à l’étude|nous étudions|we are studying|being studied|décident de ce qu|decide what we build/i;
    const NOT_YET = { fr: "Ce n’est pas encore offert.", en: "It is not offered yet." } as const;
    for (const locale of LOCALES) {
      const said = readable(pages[locale]);
      expect(said, locale).not.toMatch(STUDIED);
      expect(said, locale).toContain(NOT_YET[locale]);
    }
  });

  it("an app is never said to be in a store", () => {
    const APPS = /iPhone|Android|\bMac\b|\bapps?\b|application/i;
    const NOT_IN_STORES = {
      fr: "En validation par l’équipe Krizaka. Pas encore dans les stores.",
      en: "In validation by the Krizaka team. Not in the stores yet.",
    } as const;
    for (const locale of LOCALES) {
      const { facts } = homeWords(locale).limits;
      const named = facts.filter((fact) => APPS.test(`${fact.term} ${fact.details}`));
      expect(
        named.map((fact) => fact.details),
        locale,
      ).toEqual([NOT_IN_STORES[locale]]);
      expect(readable(pages[locale]), locale).toContain(NOT_IN_STORES[locale]);
      // No way to get one: no link to a store, no download.
      expect(
        [...hrefs(pages[locale])].filter((href) =>
          /apps\.apple|play\.google|testflight|\.dmg|\.apk|download/i.test(href),
        ),
      ).toEqual([]);
      expect(readable(pages[locale]), locale).not.toMatch(/télécharg|download/i);
    }
  });
});

/** The names of what a list holds, as they are read. */
const said = (host: Element, selector: string) =>
  [...host.querySelectorAll(selector)].map((el) => (el.textContent ?? "").replaceAll(/\s+/g, " ").trim());

describe("the club and its week, in a browser (krizaka-internal#8849)", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  /** The free times of the club's page, and the hours of the coach's agenda from top to bottom. */
  const free = (host: Element) => said(host, ".fv-times button:not(:disabled)");
  const agenda = (host: Element) => said(host, ".fv-agenda time");
  const demo = (locale: "en" | "fr") => {
    const words = homeWords(locale).demo;
    return <HomeDemo view={homeDemo(locale, words)} words={words} />;
  };
  const press = async (host: Element, label: string) => {
    const button = [...host.querySelectorAll<HTMLButtonElement>(".fv-times button")].find(
      (b) => b.textContent === label,
    )!;
    await act(async () => button.click());
  };

  it("a pressed time enters the agenda", async () => {
    for (const locale of LOCALES) {
      reducedMotion(false);
      const { host, close } = await drawn(demo(locale));
      const before = agenda(host);
      const [first] = free(host);
      expect(before).toHaveLength(2);
      expect(before).not.toContain(first);
      vi.useFakeTimers();
      await press(host, first!);
      expect(agenda(host), "not before the reader has seen their time taken").toEqual(before);
      expect(host.querySelector(".fv-pair")!.getAttribute("data-side")).toBe("client");
      await act(async () => vi.runAllTimers());
      vi.useRealTimers();
      expect(free(host)).not.toContain(first);
      expect(agenda(host)).toEqual([before[0], first, before[1]]); // 9:00, 10:30, 11:30
      expect(host.querySelector(".fv-pair")!.getAttribute("data-side")).toBe("shop");
      expect(host.querySelector("[data-landed]")!.textContent).toContain(homeWords(locale).demo.shop.you);
      // The keyboard and a screen reader follow the booking: the agenda's title holds the focus, and the result is said outside the two sides.
      expect(document.activeElement).toBe(host.querySelector('[data-of="shop"] h3'));
      const announced = host.querySelector(".fv-pair > [aria-live]")!;
      expect(announced.closest(".fv-side")).toBeNull();
      expect(announced.textContent).toContain(first);
      expect(host.textContent).toContain(homeWords(locale).demo.quip[0]);
      await close();
    }
  });

  it("a closed day is not offered", async () => {
    for (const locale of LOCALES) {
      reducedMotion(true);
      const words = homeWords(locale).hours;
      const view = homeWeek(locale, words);
      const { host, close } = await drawn(<HomeWeek view={view} />);
      const offered = () => said(host, ".fv-offered li");
      const count = () => host.querySelector(".fv-count")!.textContent;
      expect(offered()).toEqual(words.short);
      const days = [...host.querySelectorAll<HTMLButtonElement>(".fv-weekday")];
      expect(days).toHaveLength(7);
      await act(async () => days[6]!.click());
      expect(offered()).toEqual(words.short.slice(0, 6));
      expect(count()).toContain("6");
      expect(days[6]!.getAttribute("aria-pressed")).toBe("false");
      expect(days[6]!.getAttribute("aria-label")).toBe(dayState(view, view.days[6]!, false));
      for (const n of [0, 1, 2, 3, 4, 5]) {
        await act(async () => days[n]!.click());
      }
      expect(offered()).toEqual([]);
      expect(count()).toContain(words.offered.none);
      await act(async () => days[6]!.click());
      expect(offered()).toEqual([words.short[6]]);
      await close();
    }
  });

  it("reduced motion shows the result at once", async () => {
    for (const locale of LOCALES) {
      reducedMotion(true);
      const { host, close } = await drawn(demo(locale));
      const [first] = free(host);
      vi.useFakeTimers();
      await press(host, first!);
      expect(agenda(host), "no wait").toContain(first);
      expect(host.querySelector(".fv-pair")!.getAttribute("data-side")).toBe("shop");
      await close();

      // The booking on the photo stays the first one: nothing takes its place.
      const { notices } = homeWords(locale).hero;
      const notice = await drawn(<HeroNotice notices={notices} />);
      await act(async () => vi.advanceTimersByTime(60_000));
      expect(notice.host.textContent).toContain(notices[0]!.title);
      expect(notice.host.textContent).not.toContain(notices[1]!.title);
      await notice.close();
      vi.useRealTimers();
    }
  });

  it("without reduced motion a second booking takes the place of the first on the photo, once", async () => {
    reducedMotion(false);
    vi.useFakeTimers();
    const { notices } = homeWords("fr").hero;
    const { host, close } = await drawn(<HeroNotice notices={notices} />);
    expect(host.textContent).toContain(notices[0]!.title);
    await act(async () => vi.advanceTimersByTime(60_000));
    expect(host.textContent).toContain(notices[1]!.title);
    expect(host.textContent).not.toContain(notices[0]!.title);
    await close();
  });
});

describe("the home's phone menu (krizaka-internal#8487)", () => {
  beforeEach(() => reducedMotion(false, { inView: false }));
  afterEach(() => vi.unstubAllGlobals());

  /** The home in a browser, its menu opened: the panel the bar's button controls. */
  async function openMenu(page: Page, locale: "en" | "fr") {
    const home = await page({ params: Promise.resolve({ locale }) });
    const { host, close } = await drawn(<ThemeProvider>{home}</ThemeProvider>);
    const toggle = host.querySelector<HTMLButtonElement>(`button[aria-label="${MENU[locale]}"]`)!;
    await act(async () => toggle.click());
    const panel = document.getElementById(toggle.getAttribute("aria-controls")!)!;
    return { panel, close };
  }

  it("holds « Sign in » on dev, which leads to the sign-in page", async () => {
    vi.stubGlobal("fetch", async () => Response.json({ signedIn: false, signupOpen: false }));
    await import("@/components/account/BarSession");
    for (const locale of LOCALES) {
      const { panel, close } = await openMenu(Home, locale);
      await vi.waitFor(() => {
        const door = panel.querySelector(`a[href="/${locale}/sign-in"]`);
        expect(door?.textContent).toBe(SIGN_IN[locale]);
      });
      await close();
    }
  });

  it("holds the way to their space for a signed-in person", async () => {
    const account = { id: "u1", name: "Léa", email: "lea@example.com", avatarSeed: null };
    vi.stubGlobal("fetch", async () => Response.json({ signedIn: true, signupOpen: false, account }));
    vi.resetModules();
    await import("@/components/account/BarSession"); // the island's own chunk, already there when the page asks for it
    const { panel, close } = await openMenu((await import("@/app/[locale]/page")).default, "fr");
    await vi.waitFor(() => expect(panel.querySelector('a[href="/fr/app"]')).not.toBeNull());
    expect(panel.querySelector('a[href="/fr/sign-in"]')).toBeNull();
    await close();
  });

  it("holds no door in the public export", async () => {
    const { panel, close } = await openMenu(await publicHome(), "fr");
    expect(hrefs(panel.innerHTML)).toEqual(new Set(["#essayer", "#heures", "#limites", "/fr", "/en"]));
    await close();
  });
});
