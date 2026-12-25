import { SiteFooter } from "@krizaka/ui/site-footer";

import { BRAND_ID } from "@/lib/brand-id";
import { productFooterLabels } from "@/lib/footer-labels";
import { homeFooter } from "@/lib/home-page";
import type { Locale } from "@/lib/i18n";

/** The home's footer: the page's sections, the publisher and one legal line. No version, no code, no licence. */
export function HomeFooter({ locale }: Readonly<{ locale: Locale }>) {
  const config = homeFooter(locale);
  return (
    <SiteFooter
      current={BRAND_ID}
      family={false}
      labels={productFooterLabels(locale)}
      config={config}
      aria-label={config.label}
    />
  );
}
