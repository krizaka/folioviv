import { Alert } from "@krizaka/ui/alert";

import { ButtonLink } from "@/components/ButtonLink";
import { getDictionary, type Locale } from "@/lib/i18n";

/** One line on Today for the owner who received the shop of a deleted account: what was taken off its page, and where to write theirs. */
export function OwnerDetailsNotice({ locale, href }: Readonly<{ locale: Locale; href: string }>) {
  const t = getDictionary(locale).console.today.ownerDetails;
  return (
    <Alert
      tone="info"
      title={t.title}
      data-testid="owner-details-notice"
      action={
        <ButtonLink href={href} variant="secondary" size="sm">
          {t.cta}
        </ButtonLink>
      }
    >
      {t.line}
    </Alert>
  );
}
