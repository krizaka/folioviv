import { LazyBarSession } from "@/components/account/LazyBarSession";
import { barWords } from "@/lib/bar-words";
import type { Locale } from "@/lib/i18n";

/**
 * The home's way in: « Sign in », or the signed-in person's own entry (krizaka-internal#8487). The public export, closed, has
 * none: next.config.public.mjs swaps this module for `components/public-build/HomeSession.tsx`.
 */
export function HomeSession({ locale, placement }: Readonly<{ locale: Locale; placement: "bar" | "panel" }>) {
  return <LazyBarSession locale={locale} words={barWords(locale)} placement={placement} />;
}
