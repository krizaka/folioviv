import { buttonVariants } from "@krizaka/ui/button";

import { homeContact, homeWords } from "@/lib/home-page";
import type { Locale } from "@/lib/i18n";

/**
 * The home of the public export opens no door: no session entry, and none of its code in the export. Where dev holds the way in,
 * its bar holds the way to write to us, from a small tablet up (on a phone the first screen holds it). Swapped in by
 * next.config.public.mjs.
 */
export function HomeSession({ locale, placement }: Readonly<{ locale: Locale; placement: "bar" | "panel" }>) {
  if (placement === "panel") {
    return null;
  }
  return (
    <a
      href={homeContact(locale)}
      className={buttonVariants({ variant: "primary", size: "md", className: "max-[32.5rem]:hidden" })}
    >
      {homeWords(locale).bar.contact}
    </a>
  );
}
