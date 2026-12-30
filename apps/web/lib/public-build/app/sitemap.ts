import type { MetadataRoute } from "next";

// By its full name: the build copies this file to another folder.
import { PUBLIC_LOCALES, PUBLIC_ROOT_LOCALE, publicPathsIn } from "@/lib/public-build/pages.mjs";
import { SITE_URL } from "@/lib/site";

export const dynamic = "force-static";

/** A page of the export at its canonical address: a folder, with its slash. */
const address = (path: string) => `${SITE_URL}${path}/`;

/** The pages of the export in both languages; `/` is not one of its own, its canonical address is the French home's. */
export default function sitemap(): MetadataRoute.Sitemap {
  return PUBLIC_LOCALES.flatMap((locale) =>
    publicPathsIn(locale).map((path, page) => {
      const inLanguage = (language: string) => address(publicPathsIn(language)[page]!);
      const languages = Object.fromEntries(PUBLIC_LOCALES.map((language) => [language, inLanguage(language)]));
      return {
        url: address(path),
        alternates: { languages: { ...languages, "x-default": inLanguage(PUBLIC_ROOT_LOCALE) } },
      };
    }),
  );
}
