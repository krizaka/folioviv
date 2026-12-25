import { SiteFooter as FamilyFooter } from "@krizaka/ui/site-footer";

import { BRAND_ID } from "@/lib/brand-id";
import { type Locale, translator } from "@/lib/i18n";
import { publicFooter } from "@/lib/public-footer";

/**
 * The footer of the public export (krizaka-internal#4636): the family SiteFooter drawn from its data (`content/public-footer.json`):
 * grouped columns of the pages the export holds, then one legal line from `@krizaka/org`, no version, no build hash.
 * What it is given travels in the page to the browser, so it gets the fields it draws and never `org`, which holds every product's
 * development address (krizaka-internal#8083).
 * Swapped in for `components/SiteFooter` by an alias of next.config.public.mjs; the app's footer is unchanged.
 */
// ui-allow: the export's product footer, swapped in under the app's SiteFooter name by an alias; it composes the library SiteFooter, no copy of it
export function SiteFooter({ locale }: Readonly<{ locale: Locale; offOrigin?: boolean }>) {
  return (
    <FamilyFooter
      current={BRAND_ID}
      family={false}
      config={publicFooter(locale)}
      aria-label={translator(locale)("chrome.footerLabel")}
    />
  );
}
