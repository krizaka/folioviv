import type { HelpRoutes } from "@krizaka/docs/link";

import { DOC_IDS, type DocId, pagePath } from "./site";

/**
 * The owner's guide (folioviv#382): five pages, one job each. The structure is here (ids, order, the screens each page
 * explains); the words are `docs.*` in the messages, in both languages.
 */
export { DOC_IDS, type DocId };

export const isDocId = (value: string): value is DocId => (DOC_IDS as readonly string[]).includes(value);

export const docHref = (locale: "en" | "fr", id: DocId) => pagePath(locale, `docs/${id}`);

/**
 * The screens of the app that a page of the guide explains, without the language: `helpHref` of `@krizaka/docs/link` finds the page of an
 * address here, and leads to the contents for any other screen.
 */
export const HELP_ROUTES = {
  "/app/open-shop": "shop",
  "/app/[shop]/shop/new": "shop",
  "/app/[shop]/settings": "shop",
  "/app/[shop]/settings/[section]": "shop",
  "/app/[shop]/today": "bookings",
  "/app/[shop]/invoices": "invoices",
  "/app/[shop]/invoices/new": "invoices",
  "/app/[shop]/invoices/[id]": "invoices",
  "/app/[shop]/invoices/[id]/correct": "invoices",
  "/app/[shop]/books": "books",
  "/app/profile/data": "data",
} as const satisfies HelpRoutes & Record<string, DocId>;

/** The previous and next page of the guide, in reading order. */
export function neighbours(id: DocId): { previous: DocId | null; next: DocId | null } {
  const i = DOC_IDS.indexOf(id);
  return { previous: DOC_IDS[i - 1] ?? null, next: DOC_IDS[i + 1] ?? null };
}
