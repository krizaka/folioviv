import { isDemoShop } from "@folioviv/core";
import type { PublicShop } from "@folioviv/db";

import { type Locale, translator } from "@/lib/i18n";

/** The line that says the shop is fictional, above the page of a demo shop; nothing on any other shop. Under the bar, which floats over the page. */
export function DemoLine({
  shop,
  locale,
}: Readonly<{ shop: Pick<PublicShop["shop"], "slug" | "showcase">; locale: Locale }>) {
  if (!isDemoShop(shop)) return null;
  return (
    <p
      data-demo-line
      className="mx-auto w-full max-w-(--kz-page-max,72rem) px-(--kz-page-gutter,1rem) pb-3 pt-20 text-sm text-fg-muted"
    >
      {translator(locale)("console.shopPage.demoLine")}
    </p>
  );
}
