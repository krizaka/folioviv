"use client";

import { LanguageSwitch, languagesFor } from "@krizaka/ui/language-switch";
import Link from "next/link";

/** The languages a shop's owner turned on, each a link to the same page. A client part of its own: `languagesFor` can not be called on the server. */
export function ShopLanguage({
  label,
  current,
  path,
  languages,
}: Readonly<{ label: string; current: string; path: string; languages: readonly string[] }>) {
  return <LanguageSwitch label={label} current={current} languages={languagesFor(path, languages)} linkAs={Link} />;
}
