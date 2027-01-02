import { org } from "@krizaka/org";

import { PRODUCT_NAME } from "@/lib/brand";
import { homeWords } from "@/lib/home-page";
import { getDictionary } from "@/lib/i18n";
import { contactHref, KRIZAKA_URL, SITE_URL } from "@/lib/site";

export const dynamic = "force-static";

const list = (facts: readonly { term: string; details: string }[]) =>
  facts.map(({ term, details }) => `- ${term}: ${details}`).join("\n");

/** llms.txt (llmstxt.org) of the public site: the facts of its home, in the home's own words, and the pages it holds. */
function publicLlms(): string {
  const [fr, en] = [homeWords("fr"), homeWords("en")];
  const { docs, privacy } = getDictionary("en");
  const text = `# ${PRODUCT_NAME}

> ${en.hero.lead}
> ${en.state.closed}

## ${en.hours.title.join(" ")}

${en.hours.lead}

${list(en.hours.facts)}

## ${en.limits.title}

${list(en.limits.facts)}

## Key pages

- [${PRODUCT_NAME} (en)](${SITE_URL}/en/): ${en.hero.title.join(" ")}
- [${PRODUCT_NAME} (fr)](${SITE_URL}/fr/): ${fr.hero.title.join(" ")}
- [${docs.title}](${SITE_URL}/en/docs/)
- [${privacy.title}](${SITE_URL}/en/privacy/)

## ${en.footer.publisher}

- [${org.brand.name}](${KRIZAKA_URL})
- [${en.hero.contact}](${contactHref("llms", "en")})

Sitemap: ${SITE_URL}/sitemap.xml
`;
  // The word joiners hold a line together on a page; a text file has no use for them.
  return text.replaceAll("\u2060", "");
}

export function GET() {
  return new Response(publicLlms(), { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
