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
import { homeDemo, homeWeek, SHOWN } from "@/lib/home-demo";
import { homeWords } from "@/lib/home-page";
import { getDictionary } from "@/lib/i18n";

import { drawn, reducedMotion } from "./home-dom-kit";
import { HomeHero } from "./HomeHero";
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

/** The page (krizaka-internal#8651), top to bottom, as it is read. */
const VALIDATED = {
  fr: [
    "Folioviv par Krizaka",
    "Vos clients réservent seuls.",
    "Folioviv monte la page de votre commerce. Vos clients y choisissent une heure libre, sans vous appeler.",
    "En développement, sur invitation.",
    "Nous contacter",
    "Salon Cèdre et Ciseaux",
    "Coupe courte, 30 min",
    "Votre agenda",
    "Touchez une heure sur le téléphone : elle arrive dans votre agenda.",
    "Boutique de démonstration : ce salon et ses clients sont fictifs.",
    "Vous réglez vos heures une fois.",
    "Fermez un jour : il n’est plus proposé à vos clients. Votre page suit vos heures.",
    "Chez vous : vos jours d’ouverture",
    "Chez votre client : les jours proposés",
    "6 jours proposés cette semaine",
    "Horaire d’exemple",
    "Aucun compte à créer Votre client réserve dans le navigateur de son téléphone. Un code à 6 chiffres confirme son courriel.",
    "Jamais deux fois la même heure Deux clients ne peuvent pas réserver la même heure avec la même personne.",
    "Ce qu’il ne fait pas.",
    "Celles pour iPhone, Android et Mac ne sont pas encore distribuées.",
    "Ce n’est pas un constructeur de pages : vous partez d’un modèle et vous ordonnez ses sections.",
    "Il n’est pas fait pour les restaurants, les cafés, les bars et les boulangeries où l’on mange sur place.",
    "Comment vos clients prennent-ils rendez-vous aujourd’hui ?",
    "En développement, sur invitation.",
    "Nous contacter",
    "Cette page",
    "Éditeur",
    "Confidentialité",
  ],
  en: [
    "Folioviv by Krizaka",
    "Your clients book on their own.",
    "Folioviv builds your business’s page. Your clients pick a free time there, without calling you.",
    "In development, by invitation.",
    "Contact us",
    "Salon Cèdre et Ciseaux",
    "Short cut, 30 min",
    "Your agenda",
    "Tap a time on the phone: it lands in your agenda.",
    "Demonstration shop: this salon and its clients are fictional.",
    "You set your hours once.",
    "Close a day: it is no longer offered to your clients. Your page follows your hours.",
    "At your place: your opening days",
    "At your client’s: the days offered",
    "6 days offered this week",
    "Example hours",
    "No account to create Your client books in their phone’s browser. A 6-digit code confirms their e-mail.",
    "Never the same time twice Two clients cannot book the same time with the same person.",
    "What it does not do.",
    "Those for iPhone, Android and Mac are not distributed yet.",
    "It is not a page builder: you start from a template and you order its sections.",
    "It is not made for restaurants, cafés, bars and bakeries where people eat on site.",
    "How do your clients book an appointment today?",
    "In development, by invitation.",
    "Contact us",
    "This page",
    "Publisher",
    "Privacy",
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
          "#heures",
          "#limites",
          contact,
          "https://www.krizaka.com",
          `/${locale}/privacy`,
          ...doors.map((door) => `/${locale}/${door}`),
        ]),
      );
    }
  });

  it("the home has one primary action, the first screen's: the same way in is quiet at the end", () => {
    for (const locale of LOCALES) {
      const [hero = "", rest = ""] = pages[locale].split("<main").at(-1)!.split("</header>");
      expect(hero.match(/data-primary/g)).toHaveLength(1);
      expect(rest.match(/data-primary/g)).toBeNull();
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
      expect(readable(body.querySelector("h1")!.outerHTML).trim()).toBe(VALIDATED[locale][1]);
      expect(readable(body.querySelector(".kz-hero-lead")!.outerHTML).trim()).toBe(VALIDATED[locale][2]);
    }
  });

  it("the home shows no recording and no picture", () => {
    for (const locale of LOCALES) {
      expect(pages[locale]).not.toMatch(/<(video|img|picture)\b/);
    }
  });
});

/** The names of what a list holds, as they are read. */
const said = (host: Element, selector: string) =>
  [...host.querySelectorAll(selector)].map((el) => (el.textContent ?? "").replaceAll(/\s+/g, " ").trim());

describe("the salon and its week, in a browser (krizaka-internal#8651)", () => {
  afterEach(() => vi.unstubAllGlobals());

  /** The free times of the salon, and the hours of its agenda from top to bottom. */
  const free = (host: Element) => said(host, ".kz-booking-shop ul button:not(:disabled)");
  const agenda = (host: Element) => said(host, ".kz-booking-agenda li > div > span:first-child > span:first-child");

  it("a pressed time enters the agenda", async () => {
    for (const locale of LOCALES) {
      reducedMotion(false, { inView: false });
      const { host, close } = await drawn(<HomeHero locale={locale} />);
      const before = agenda(host);
      const [first] = free(host);
      expect(before).not.toContain(first);
      vi.useFakeTimers();
      const button = [...host.querySelectorAll<HTMLButtonElement>(".kz-booking-shop ul button")].find(
        (b) => b.textContent === first,
      )!;
      await act(async () => button.click());
      await act(async () => vi.runAllTimers());
      vi.useRealTimers();
      expect(free(host)).not.toContain(first);
      expect(agenda(host)).toEqual([before[0], first, before[1]]); // 9:00, 10:30, 11:30
      expect(host.textContent).toContain(homeWords(locale).demo.after);
      await close();
    }
  });

  it("a closed day is not offered", async () => {
    for (const locale of LOCALES) {
      reducedMotion(true);
      const words = homeWords(locale).hours;
      const { host, close } = await drawn(<HomeWeek view={homeWeek(locale, words)} />);
      const offered = () => said(host, "details li > span:first-child");
      expect(offered()).toEqual(words.days.slice(0, 6));
      const switches = [...host.querySelectorAll<HTMLButtonElement>('[role="switch"]')];
      expect(switches).toHaveLength(7);
      await act(async () => switches[1]!.click());
      expect(offered()).toEqual(words.days.slice(0, 6).filter((_, n) => n !== 1));
      expect(host.querySelector("summary")!.textContent).toContain("5");
      for (const n of [0, 2, 3, 4, 5]) {
        await act(async () => switches[n]!.click());
      }
      expect(offered()).toEqual([]);
      expect(host.querySelector("summary")!.textContent).toContain(getDictionary(locale).console.shopPage.noTimes);
      await close();
    }
  });

  it("reduced motion shows the result at once", async () => {
    for (const locale of LOCALES) {
      reducedMotion(true);
      const { host, close } = await drawn(<HomeHero locale={locale} />);
      const shown = homeDemo(locale, homeWords(locale).demo).times.find((time) => time.id === SHOWN)!.label;
      expect(free(host)).not.toContain(shown);
      expect(agenda(host).at(-1)).toBe(shown);
      expect(host.textContent).toContain(homeWords(locale).demo.after);
      await close();
    }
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
    expect(hrefs(panel.innerHTML)).toEqual(new Set(["#heures", "#limites", "/fr", "/en"]));
    await close();
  });
});
