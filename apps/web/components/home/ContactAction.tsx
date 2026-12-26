import { ActionBar } from "@krizaka/ui/action-bar";

/**
 * The one way in, and right under it the sentence that says the access is closed: in the first screen and at the end.
 * krizaka-internal#8032 decides whether @krizaka/ui takes the sentence (`EnvironmentNotice` renders nothing in production).
 */
export function ContactAction({
  label,
  contact,
  example,
  closed,
  primary = false,
}: Readonly<{
  label: string;
  contact: { href: string; label: string };
  /** The quiet companion of the first screen. */ example?: { href: string; label: string };
  closed: string;
  /** The page's one primary action (D1b, docs/UX_DECISIONS.md): the first screen's, never the one at the end. */ primary?: boolean;
}>) {
  return (
    <>
      <ActionBar label={label} size="lg" primaryFirst={primary} actions={example ? [contact, example] : [contact]} />
      <p className="m-0 max-w-[52ch] text-body-sm text-pretty text-fg-secondary">{closed}</p>
    </>
  );
}
