import { isDemoShop } from "@folioviv/core";

import { type Locale, translator } from "@/lib/i18n";

/** The line that says the shop is fictional, above the page of a demo shop; nothing on any other shop. Under the bar, which floats over the page. */
export function DemoLine({ slug, locale }: Readonly<{ slug: string; locale: Locale }>) {
  if (!isDemoShop(slug)) return null;
  return (
    <p
      data-demo-line
      className="mx-auto w-full max-w-(--kz-page-max,72rem) px-(--kz-page-gutter,1rem) pb-3 pt-20 text-sm text-fg-muted"
    >
      {translator(locale)("console.shopPage.demoLine")}
    </p>
  );
}
