// @vitest-environment jsdom
import { createRequire } from "node:module";

import { ThemeProvider } from "@krizaka/ui/theme";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push() {}, replace() {}, refresh() {}, prefetch() {} }),
  usePathname: () => "/fr",
}));

import Home from "@/app/[locale]/page";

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

/** The validated page (krizaka-internal#8028), top to bottom, as the founder read it. */
const VALIDATED = {
  fr: [
    "Folioviv par Krizaka",
    "Votre vitrine arrive montée.",
    "Vos clients y réservent seuls.",
    "Pour les commerces de services du Québec qui travaillent sur rendez-vous : vous entrez vos services et vos heures, Folioviv monte la page de votre métier.",
    "Nous contacter",
    "Voir trois vitrines",
    "En développement, sur invitation.",
    "Téléphone Votre client choisit une heure libre dans le navigateur de son téléphone, puis donne son nom et son accord. Il n’a rien à installer.",
    "Web La même boutique sur un ordinateur : sa page, ses secteurs, puis ses services et leurs prix de démo.",
    "Enregistrements réels de Folioviv, sur une boutique de démonstration fictive, « Pattes de Saint-Henri ». Les prix affichés sont des prix de démo.",
    "Montée pour votre métier.",
    "Salon de coiffure",
    "Studio d’entraînement",
    "Promenade de chiens",
    "Trois boutiques de démonstration fictives ; leurs prix sont des prix de démo.",
    "Il y a deux modèles par métier",
    "Votre client réserve sans vous.",
    "Il choisit un service, puis une heure : seules les heures vraiment libres lui sont proposées.",
    "Il réserve sans créer de compte : un code à 6 chiffres confirme son courriel.",
    "Deux clients ne peuvent pas réserver la même heure avec la même personne.",
    "Son consentement n’est jamais coché d’avance.",
    "Vous réglez vos heures une fois.",
    "macOS Le marchand ajoute un jour de congé.",
    "Vous fixez vos plages d’ouverture, jour par jour.",
    "Un jour de congé retire ce jour de votre page.",
    "Ce qu’il ne fait pas.",
    "Les applications pour iPhone, Android et Mac ne sont pas encore distribuées.",
    "Ce n’est pas un constructeur de pages libre : vous partez d’un modèle et vous ordonnez ses sections.",
    "Il n’est pas fait pour les restaurants, les cafés, les bars et les boulangeries où l’on mange sur place.",
    "Vos clients ne paient pas en ligne au moment de réserver.",
    "Comment vos clients prennent-ils rendez-vous aujourd’hui ?",
    "Nous contacter",
    "En développement, sur invitation.",
    "Cette page",
    "Éditeur",
    "Confidentialité",
  ],
  en: [
    "Folioviv by Krizaka",
    "Your storefront arrives built.",
    "Your clients book on their own.",
    "For Québec service businesses that work by appointment: you enter your services and your hours, Folioviv sets up the page of your trade.",
    "Contact us",
    "See three storefronts",
    "In development, by invitation.",
    "Phone Your client picks a free time in their phone’s browser, then gives their name and their consent. They install nothing.",
    "Web The same shop on a computer: its page, its service areas, then its services and their demo prices.",
    "Real recordings of Folioviv, on a fictional demo shop, “Pattes de Saint-Henri”. The prices shown are demo prices.",
    "Set up for your trade.",
    "Hair salon",
    "Training studio",
    "Dog walking",
    "Three fictional demo shops; their prices are demo prices.",
    "There are two templates per trade",
    "Your client books without you.",
    "They pick a service, then a time: only the times that are really free are offered.",
    "They book without creating an account: a 6-digit code confirms their e-mail.",
    "Two clients cannot book the same time with the same person.",
    "Their consent is never ticked in advance.",
    "You set your hours once.",
    "macOS The merchant adds a day off.",
    "You set your opening hours, day by day.",
    "A day off takes that day off your page.",
    "What it does not do.",
    "The apps for iPhone, Android and Mac are not distributed yet.",
    "It is not a free page builder: you start from a template and you order its sections.",
    "It is not made for restaurants, cafés, bars and bakeries where people eat on site.",
    "Your clients do not pay online when they book.",
    "How do your clients book with you today?",
    "Contact us",
    "In development, by invitation.",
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
          "#metier",
          "#client",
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

  it("the home draws no empty frame: each figure shows a recording or a still, and none is announced", () => {
    for (const locale of LOCALES) {
      const figures = [...new DOMParser().parseFromString(pages[locale], "text/html").querySelectorAll("figure")];
      expect(figures.length).toBeGreaterThan(0);
      for (const figure of figures) {
        expect(figure.querySelector("img, video"), readable(figure.outerHTML)).not.toBeNull();
      }
      expect(readable(pages[locale])).not.toMatch(/à venir|to come/i);
    }
  });

  it("the server sends both themes, each hidden in the other: no flash of the wrong take", () => {
    for (const locale of LOCALES) {
      for (const name of [`phone-booking-${locale}`, `web-shop-${locale}`, `mac-hours-${locale}`]) {
        expect(pages[locale]).toMatch(new RegExp(`<div class="dark:hidden">.{0,400}/${name}-light-poster\\.`));
        expect(pages[locale]).toMatch(new RegExp(`<div class="hidden dark:block">.{0,400}/${name}-dark-poster\\.`));
      }
      expect(pages[locale]).toContain(`/metier-coiffure-${locale}-light.`);
      expect(pages[locale]).toContain(`/metier-coiffure-${locale}-dark.`);
      expect(pages[locale]).not.toContain(`-${locale === "fr" ? "en" : "fr"}-light`);
    }
  });
});

describe("the home's phone menu (krizaka-internal#8487)", () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  // What jsdom has not, on a light phone.
  beforeEach(() => {
    vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockReturnValue();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  /** The home in a browser, its menu opened: the panel the bar's button controls. */
  async function openMenu(page: Page, locale: "en" | "fr") {
    const host = document.body.appendChild(document.createElement("div"));
    const root = createRoot(host);
    const home = await page({ params: Promise.resolve({ locale }) });
    await act(async () => root.render(<ThemeProvider>{home}</ThemeProvider>));
    const toggle = host.querySelector<HTMLButtonElement>(`button[aria-label="${MENU[locale]}"]`)!;
    await act(async () => toggle.click());
    const panel = document.getElementById(toggle.getAttribute("aria-controls")!)!;
    return {
      panel,
      close: async () => {
        await act(async () => root.unmount());
        host.remove();
      },
    };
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
    expect(hrefs(panel.innerHTML)).toEqual(new Set(["#metier", "#heures", "#limites", "/fr", "/en"]));
    await close();
  });
});
