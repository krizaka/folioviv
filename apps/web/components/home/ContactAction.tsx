import { ActionBar } from "@krizaka/ui/action-bar";

import { homeContact, homeWords } from "@/lib/home-page";
import type { Locale } from "@/lib/i18n";

/** The one way in: in the first screen, where it is the page's one primary action (D1b, docs/UX_DECISIONS.md), and at the end. */
export function ContactAction({ locale, primary = false }: Readonly<{ locale: Locale; primary?: boolean }>) {
  const { actions, contact } = homeWords(locale).hero;
  return (
    <ActionBar
      label={actions}
      size="lg"
      primaryFirst={primary}
      actions={[{ href: homeContact(locale), label: contact }]}
    />
  );
}
