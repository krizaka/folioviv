import { org } from "@krizaka/org";
import type { LoopFocus } from "@krizaka/ui/pausable-loop";
import type { SiteFooterConfig } from "@krizaka/ui/site-footer";

import en from "@/messages/site/en.json";
import fr from "@/messages/site/fr.json";

import { bindProduct } from "./brand";
import { publicBuild } from "./build-target";
import type { LoopId } from "./home-media";
import type { Locale } from "./i18n";
import { contactHref, KRIZAKA_URL, pagePath } from "./site";

export type HomeWords = typeof en.home;

/** The home's words, in their own catalogue and read on the server only: the shop pages load no byte of them. */
const WORDS: Record<Locale, HomeWords> = { en: bindProduct(en.home), fr: bindProduct(fr.home) };
export const homeWords = (locale: Locale): HomeWords => WORDS[locale];

/** Who may come in: the public export is closed; elsewhere the team opens the accounts, and they sign in (krizaka-internal#8487). */
export const accessState = (locale: Locale): string => homeWords(locale).state[publicBuild ? "closed" : "byTeam"];

/** The one way to reach us: Krizaka's contact form. */
export const homeContact = (locale: Locale): string => contactHref("home", locale);

/** The page's sections, by the id their title carries: the bar's anchors and the footer's. */
export const SECTIONS = {
  trade: "metier",
  client: "client",
  hours: "heures",
  limits: "limites",
  contact: "contact",
} as const;
export const anchor = (section: keyof typeof SECTIONS): string => `#${SECTIONS[section]}`;

/** The box of each recording, and the excerpt a phone enlarges so the words of a wide one stay legible. */
export const LOOP_BOX: Record<LoopId, { ratio: number; focus?: LoopFocus }> = {
  phone: { ratio: 390 / 680 },
  web: { ratio: 16 / 9, focus: { x: 0, y: 0.5, zoom: 1.8 } },
  mac: { ratio: 1100 / 688, focus: { x: 0.45, y: 1, zoom: 2.2 } },
};

/**
 * The footer's settings, built on the server (`resolveFooterSettings` lives in a client module): the page's sections, the
 * publisher, then one legal line from `@krizaka/org`. The privacy page is Folioviv's own, the one that describes its data.
 */
export function homeFooter(locale: Locale): SiteFooterConfig {
  const { bar, footer } = homeWords(locale);
  const { legalName, neq, city } = org.company;
  return {
    label: footer.label,
    columns: [
      {
        id: "page",
        title: footer.page,
        links: (["trade", "client", "hours", "limits"] as const).map((id) => ({ label: bar[id], href: anchor(id) })),
      },
      {
        id: "publisher",
        title: footer.publisher,
        links: [
          { label: footer.contact, href: homeContact(locale), external: true },
          { label: org.brand.name, href: KRIZAKA_URL, external: true },
        ],
      },
    ],
    legal: {
      legalName,
      neq,
      city,
      showVersion: false,
      links: [{ label: footer.privacy, href: pagePath(locale, "privacy") }],
    },
    social: [],
  };
}
