import { describe, expect, it } from "vitest";

import { homeWords } from "./home-page";
import { LOCALES } from "./i18n";
import { GET as publicLlms } from "./public-build/app/llms.txt/route";
import { llmsText, pageMetadata, siteJsonLd } from "./seo";

/** What the product also does and its home does not show, and the promise of a deletion it does not keep whole. */
const NOT_SHOWN =
  /factur|invoic|\btax|\b(TPS|TVQ|GST|QST)\b|ledger|revenu|compta|account(ing|ant)|effac|supprim|erase|delet/i;
/** The facts of an llms.txt: what stands before the list of its pages. */
const facts = (text: string) => text.split("## Key pages")[0]!;

describe("what a search engine and an assistant read of the home (krizaka-internal#8651)", () => {
  it("the metadata promises only what the home shows", async () => {
    for (const locale of LOCALES) {
      const { hero, state } = homeWords(locale);
      const title = `Folioviv · ${hero.title.join(" ")}`;
      const description = `${hero.lead} ${state.closed.split(".", 1)[0]}.`;
      const home = pageMetadata(locale, "home");
      expect(home).toMatchObject({
        title: { absolute: title },
        description,
        openGraph: { title, description },
        twitter: { title, description },
      });
      expect(siteJsonLd(locale)["@graph"][1]).toMatchObject({ description });
      expect(JSON.stringify([home, siteJsonLd(locale)])).not.toMatch(NOT_SHOWN);
    }
    for (const text of [llmsText(), await publicLlms().text()]) {
      expect(facts(text)).toContain(homeWords("en").hero.lead);
      expect(facts(text)).not.toMatch(NOT_SHOWN);
    }
  });
});
