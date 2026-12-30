import { isDemoShop } from "@folioviv/core";
import type { PublicShop } from "@folioviv/db";
import { PlatformBar } from "@krizaka/ui/platform-bar";

import { BrandLockup } from "@/components/BrandLockup";
import { OriginLink } from "@/components/OriginLink";
import { PRODUCT_NAME } from "@/lib/brand";
import { type Locale, translator } from "@/lib/i18n";

import { ShopLanguage } from "./ShopLanguage";

/**
 * The bar above a shop's page: the page is the shop's, so Folioviv only signs it, offers the languages its owner turned on, and says on a
 * demo shop that everything is fictional (krizaka-internal#8249). No sign-in, no menu, not sticky.
 */
export function ShopBar({
  shop,
  locale,
  contentLocale,
  path,
  languages,
  offOrigin = false,
}: Readonly<{
  shop: Pick<PublicShop["shop"], "slug" | "showcase">;
  locale: Locale;
  /** The language of the page's content (Spanish included). */ contentLocale: string;
  path: string;
  /** The languages the owner offers. */ languages: readonly string[];
  /** The page is a shop's own origin: its link to the product does not prefetch. */ offOrigin?: boolean;
}>) {
  const t = translator(locale);
  return (
    <PlatformBar
      label={PRODUCT_NAME}
      brand={
        <OriginLink
          href={`/${locale}`}
          offOrigin={offOrigin}
          aria-label={t("chrome.brandHome")}
          className="inline-flex min-h-11 items-center no-underline"
        >
          <BrandLockup locale={locale} size={22} />
        </OriginLink>
      }
      notice={isDemoShop(shop) ? { message: t("console.shopPage.demoLine") } : undefined}
      end={
        languages.length > 1 ? (
          <ShopLanguage label={t("chrome.languageLabel")} current={contentLocale} path={path} languages={languages} />
        ) : undefined
      }
    />
  );
}
