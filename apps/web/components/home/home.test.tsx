// @vitest-environment jsdom
import { ThemeProvider } from "@krizaka/ui/theme";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push() {}, replace() {}, refresh() {}, prefetch() {} }),
  usePathname: () => "/fr",
}));

import Home from "@/app/[locale]/page";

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
    "Capture à venir",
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
    "Capture to come",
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

describe("the home, rendered (krizaka-internal#8075)", async () => {
  const render = async (locale: "en" | "fr") =>
    renderToStaticMarkup(<ThemeProvider>{await Home({ params: Promise.resolve({ locale }) })}</ThemeProvider>);
  const pages = { fr: await render("fr"), en: await render("en") };
  const LOCALES = ["fr", "en"] as const;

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

  it("the home opens no closed door and links no code", () => {
    for (const locale of LOCALES) {
      const contact = `https://www.krizaka.com/${locale}/contact?topic=folioviv&source=home`;
      const links = [...pages[locale].matchAll(/<a\b[^>]*?\bhref="([^"]*)"/g)].map(([, href]) =>
        href!.replaceAll("&amp;", "&"),
      );
      expect(new Set(links)).toEqual(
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

  it("the closed access is said twice", () => {
    for (const locale of LOCALES) {
      const [hero = "", rest = ""] = pages[locale].split("<main").at(-1)!.split("</header>");
      expect(readable(hero)).toContain(CLOSED[locale]);
      const closing = readable(rest.slice(rest.indexOf('id="contact"')));
      expect(closing).toContain(CLOSED[locale]);
      expect(readable(pages[locale]).split(CLOSED[locale])).toHaveLength(3);
    }
  });

  it("the missing phone capture is said, not faked", () => {
    const said = { fr: "Capture à venir", en: "Capture to come" };
    for (const locale of LOCALES) {
      const figures = pages[locale].split("<figure").map((f) => f.split("</figure>")[0]!);
      const pending = figures.filter((f) => f.includes(said[locale]));
      expect(pending).toHaveLength(1);
      expect(pending[0]).toContain("iPhone");
      expect(pending[0]).not.toMatch(/<(img|video|svg)\b/);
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
