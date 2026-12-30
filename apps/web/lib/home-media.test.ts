import { describe, expect, it } from "vitest";

import { homeLoop, merchantLoop, parseHomeMedia, tradeStill } from "./home-media";

const CDN = "https://krizaka-assets.b-cdn.net/sites/folioviv/home/";
const onTheCdn = (url: string, slot: string, ext: string) => {
  expect(url.startsWith(`${CDN}${slot}.`)).toBe(true);
  expect(url.endsWith(`.${ext}`)).toBe(true);
  expect(url.slice(`${CDN}${slot}.`.length, -ext.length - 1)).toMatch(/^[0-9a-f]{10}$/);
};
const key = (name: string) => `sites/folioviv/home/${name}`;
const take = (name: string) => ({
  webm: key(`${name}.0123456789.webm`),
  mp4: key(`${name}.0123456789.mp4`),
  poster: key(`${name}-poster.0123456789.jpg`),
});
const takes = <T>(of: (slot: string) => T) => ({
  fr: { light: of("fr-light"), dark: of("fr-dark") },
  en: { light: of("en-light"), dark: of("en-dark") },
});
const loops = (name: string) => takes((slot) => take(`${name}-${slot}`));
const stills = (name: string) => takes((slot) => key(`${name}-${slot}.0123456789.jpg`));
const file = () => ({
  loops: { phone: loops("phone-booking"), web: loops("web-shop"), mac: loops("mac-hours") },
  trades: {
    coiffure: stills("metier-coiffure"),
    entrainement: stills("metier-entrainement"),
    promenade: stills("metier-promenade"),
  },
});

describe("the home's media file", () => {
  it("every recording and every trade has its four takes on the CDN", () => {
    const recordings = { phone: "phone-booking", web: "web-shop", mac: "mac-hours" } as const;
    for (const locale of ["fr", "en"] as const) {
      for (const theme of ["light", "dark"] as const) {
        for (const [id, name] of Object.entries(recordings)) {
          const urls = homeLoop(id as keyof typeof recordings, locale)[theme];
          onTheCdn(urls.webm, `${name}-${locale}-${theme}`, "webm");
          onTheCdn(urls.mp4, `${name}-${locale}-${theme}`, "mp4");
          onTheCdn(urls.poster, `${name}-${locale}-${theme}-poster`, "jpg");
        }
        for (const trade of ["coiffure", "entrainement", "promenade"] as const) {
          onTheCdn(tradeStill(trade, locale)[theme], `metier-${trade}-${locale}-${theme}`, "jpg");
        }
      }
    }
  });

  it("a name without its hash or outside the home folder is refused", () => {
    expect(() => parseHomeMedia(file())).not.toThrow();
    for (const bad of [
      key("metier-coiffure-fr-light.jpg"),
      key("metier-coiffure-fr-light.012345678.jpg"),
      key("metier-coiffure-fr-light.012345678Z.jpg"),
      key("stills/metier-coiffure-fr-light.0123456789.jpg"),
      "sites/folioviv/tour/metier-coiffure-fr-light.0123456789.jpg",
      `${CDN}metier-coiffure-fr-light.0123456789.jpg`,
      key("metier-coiffure-fr-light.0123456789.png"),
    ]) {
      const data = file();
      data.trades.coiffure.fr.light = bad;
      expect(() => parseHomeMedia(data), bad).toThrow();
    }
  });

  it("the merchant's phone take may be absent", () => {
    expect(merchantLoop("fr")).toBeNull();
    expect(merchantLoop("en", parseHomeMedia(file()))).toBeNull();
    const filled = parseHomeMedia({ ...file(), merchant: loops("merchant") });
    expect(merchantLoop("en", filled)?.dark.webm).toBe(`${CDN}merchant-en-dark.0123456789.webm`);
  });
});
