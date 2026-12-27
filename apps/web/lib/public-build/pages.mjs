/**
 * What the public export of Folioviv holds (krizaka-internal#4626). Plain data, no file read: the pages and the site files import it (the footer,
 * the sitemap), and `routes.mjs` re-exports it for the build script and the checks.
 */

/** The page folders under `app/[locale]/` that it holds ("" is the home; `docs/[page]` are the five guide pages the docs hub links to). */
export const PUBLIC_PAGES = ["", "docs", "docs/[page]", "privacy"];

export const PUBLIC_LOCALES = ["fr", "en"];

/**
 * The language of `/`: the home itself, copied by the build. The host routes by prefix, so it cannot redirect that one path (krizaka-internal#6508).
 * French, as for every address without a language (`FALLBACK_LOCALE` of lib/locale-negotiation.ts, checked equal by a test).
 */
export const PUBLIC_ROOT_LOCALE = "fr";

/** The five pages of the guide (`DOC_IDS` of lib/site.ts, checked equal by a test: this file is plain JS for the build script). */
export const PUBLIC_DOC_IDS = ["shop", "bookings", "invoices", "books", "data"];

/** The paths of the export in one language, always in the same order. */
export const publicPathsIn = (locale) => [
  `/${locale}`,
  `/${locale}/docs`,
  ...PUBLIC_DOC_IDS.map((id) => `/${locale}/docs/${id}`),
  `/${locale}/privacy`,
];

/** The routes the export holds, as the check reads them in the output folder (`/`, `/fr`, `/fr/docs`, `/fr/docs/shop`, …). */
export const PUBLIC_ROUTES = ["/", ...PUBLIC_LOCALES.flatMap(publicPathsIn)];
