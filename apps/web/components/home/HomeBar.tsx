"use client";

import { languagesFor } from "@krizaka/ui/language-switch";
import { NavBar } from "@krizaka/ui/nav-bar";
import { ThemeToggle } from "@krizaka/ui/theme";
import Link from "next/link";
import type { ReactNode } from "react";

import type { HomeWords } from "@/lib/home-page";
import type { Locale } from "@/lib/i18n";

/** The page's languages, French first. */
const LANGUAGES: readonly Locale[] = ["fr", "en"];

/**
 * The home's floating bar: the mark, three anchors of the page, the theme, the language and the way in (`HomeSession`, none in
 * the public export). A client island: the server says its words and draws its mark.
 */
export function HomeBar({
  locale,
  words,
  brand,
  links,
  sessionBar,
  sessionPanel,
}: Readonly<{
  locale: Locale;
  words: HomeWords["bar"];
  brand: ReactNode;
  links: readonly { href: string; label: string }[];
  sessionBar: ReactNode;
  sessionPanel: ReactNode;
}>) {
  const home = `/${locale}`;
  const preferences = (
    <>
      <ThemeToggle label={words.theme} variant="ghost" />
      <NavBar.Language
        label={words.language}
        current={locale}
        languages={languagesFor(home, LANGUAGES)}
        linkAs={Link}
      />
    </>
  );
  return (
    <div className="pointer-events-none sticky top-0 z-50 h-0 px-3">
      <div className="relative top-3">
        <NavBar.Root label={words.nav} className="pointer-events-auto mx-auto max-w-(--kz-page-max,72rem)">
          <NavBar.Brand asChild>
            <Link href={home}>{brand}</Link>
          </NavBar.Brand>
          <NavBar.Items>
            {links.map((l) => (
              <NavBar.Link key={l.href} href={l.href}>
                {l.label}
              </NavBar.Link>
            ))}
          </NavBar.Items>
          <NavBar.Actions className="gap-1">
            <span className="hidden items-center gap-1 md:inline-flex">{preferences}</span>
            {sessionBar}
            <NavBar.Mobile openLabel={words.menu} closeLabel={words.menu} className="gap-1 p-3">
              {links.map((l) => (
                <NavBar.MobileLink key={l.href} href={l.href}>
                  {l.label}
                </NavBar.MobileLink>
              ))}
              <NavBar.MobilePreferences label={words.preferences}>{preferences}</NavBar.MobilePreferences>
              {sessionPanel}
            </NavBar.Mobile>
          </NavBar.Actions>
        </NavBar.Root>
      </div>
    </div>
  );
}
