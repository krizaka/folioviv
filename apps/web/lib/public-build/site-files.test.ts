import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { GET as socialCard } from "@/app/og.png/route";
import { homeWords } from "@/lib/home-page";
import { CRAWLERS, pageMetadata } from "@/lib/seo";

import { GET as llms } from "./app/llms.txt/route";
import robots from "./app/robots";
import sitemap from "./app/sitemap";
import { PUBLIC_ROUTES } from "./routes.mjs";

/** The card as it is drawn: the element and the size given to `next/og`. */
const drawn = vi.hoisted(() => ({ cards: [] as { card: unknown; size: unknown }[] }));
vi.mock("next/og", () => ({
  ImageResponse: class {
    constructor(card: unknown, size: unknown) {
      drawn.cards.push({ card, size });
    }
  },
}));

const SITE = "https://www.folioviv.com";

/** What www.folioviv.com says to search engines, to assistants and to whoever receives its link (krizaka-internal#8504). */
describe("the files of the public site beside its pages", () => {
  it("robots.txt opens the site to every crawler and names the sitemap", () => {
    expect(robots()).toEqual({
      rules: [{ userAgent: "*", allow: "/" }, ...CRAWLERS.map((userAgent) => ({ userAgent, allow: "/" }))],
      sitemap: `${SITE}/sitemap.xml`,
    });
  });

  it("sitemap.xml lists the canonical address of every public page, in both languages, and no other", () => {
    const pages = sitemap();
    expect(pages.map(({ url }) => url)).toEqual(
      PUBLIC_ROUTES.filter((route) => route !== "/").map((route) => `${SITE}${route}/`),
    );
    expect(pages.find(({ url }) => url === `${SITE}/en/docs/shop/`)?.alternates?.languages).toEqual({
      fr: `${SITE}/fr/docs/shop/`,
      en: `${SITE}/en/docs/shop/`,
      "x-default": `${SITE}/fr/docs/shop/`,
    });
  });

  it("og.png says the home's own headline and state, French then English, and both languages name it", async () => {
    await socialCard();
    const [{ card, size }] = drawn.cards as [{ card: ReactElement; size: unknown }];
    expect(size).toEqual({ width: 1200, height: 630 });
    const said = renderToStaticMarkup(card).replaceAll(/<[^>]*>/g, "\n");
    const [fr, en] = [homeWords("fr").hero.title, homeWords("en").hero.title];
    const lines = ["Folioviv", ...fr, en.join(" "), "En développement, sur invitation · In development, by invitation"];
    expect(said.split("\n").filter(Boolean)).toEqual(lines);
    for (const locale of ["fr", "en"] as const) {
      expect(pageMetadata(locale, "home").openGraph?.images).toMatchObject([
        { url: `${SITE}/og.png`, ...(size as object) },
      ]);
    }
  });

  it("llms.txt says the facts of the home, in its words, and leads to the public pages only", async () => {
    const answer = llms();
    expect(answer.headers.get("content-type")).toBe("text/plain; charset=utf-8");
    const text = await answer.text();
    const { hero, state, hours, limits } = homeWords("en");
    for (const fact of [
      hero.lead,
      hero.title.join(" "),
      state.closed,
      hours.lead,
      ...[...hours.facts, ...limits.facts].map((f) => f.details),
    ]) {
      expect(text).toContain(fact.replaceAll("\u2060", ""));
    }
    expect(text).not.toContain("\u2060");
    const addresses = [...text.matchAll(/https:\/\/www\.folioviv\.com(\/[^\s)]*)/g)].map(([, path]) => path!);
    expect(addresses.length).toBeGreaterThan(2);
    expect(addresses.filter((path) => path !== "/sitemap.xml" && !PUBLIC_ROUTES.includes(path.slice(0, -1)))).toEqual(
      [],
    );
  });
});
