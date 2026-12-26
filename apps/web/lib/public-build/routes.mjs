import { readdirSync } from "node:fs";
import { join } from "node:path";

import { PUBLIC_PAGES } from "./pages.mjs";

/**
 * The public export of Folioviv (krizaka-internal#4626): the pages a visitor may read while the product is paused and has no sign-in there.
 * One list, read by the build script (which stages exactly these page files), the export check and its test.
 * A page is added here AND reviewed for server parts: nothing else is ever exported. Left out: pricing, explore, terms, sign-in, download.
 */
export { PUBLIC_DOC_IDS, PUBLIC_LOCALES, PUBLIC_PAGES, PUBLIC_ROOT_LOCALE, PUBLIC_ROUTES } from "./pages.mjs";

/** The folder of `apps/web` the export is written to: read by the build, its check and the spec of www.folioviv.com. */
export const PUBLIC_OUT_DIR = "out-public";

/** The HTML files of `public/` (the search console's verification): copied as they are, they are files of the site, never a route. */
export const PUBLIC_ASSET_PAGES = readdirSync(new URL("../../public", import.meta.url))
  .filter((name) => name.endsWith(".html"))
  .map((name) => `/${name.replace(/\.html$/, "")}`);

/** Files of `app/` the staged project needs besides the page files (styles, icons): never a route of their own. */
export const PUBLIC_APP_ASSETS = ["globals.css", "icon.svg", "apple-icon.png"];

/** The social card, the app's own: drawn once, at build. */
const SOCIAL_CARD = join("og.png", "route.tsx");

/**
 * The files the export writes in its own way, from `lib/public-build/app`: the app's robots.txt is read per request, and its sitemap and
 * llms.txt name pages that the export does not hold.
 */
export const PUBLIC_OWN_FILES = ["robots.ts", "sitemap.ts", join("llms.txt", "route.ts")];

/** What the site serves beside its pages, by the name a visitor asks for (krizaka-internal#8504). */
export const PUBLIC_SITE_FILES = ["robots.txt", "sitemap.xml", "og.png", "llms.txt"];

/** What the staged project links to, unchanged, from `apps/web`: the code the pages import (and the build-time files they read). */
export const PUBLIC_SHARED_ENTRIES = [
  "components",
  "lib",
  "messages",
  "content",
  "public",
  "package.json",
  "postcss.config.mjs",
];

/** The target the staged build is made for (read at build time by lib/build-target.ts). */
export const PUBLIC_TARGET = "public";

/** The files of `app/` the staged project links, relative to it: the locale layout, the page of each exported folder, the assets, the social card. */
export const stagedAppFiles = () => [
  ...PUBLIC_APP_ASSETS,
  SOCIAL_CARD,
  join("[locale]", "layout.tsx"),
  ...PUBLIC_PAGES.map((page) => join("[locale]", page, "page.tsx")),
];
