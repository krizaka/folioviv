/**
 * The home's recordings and stills, on the Krizaka media CDN under hashed, immutable names (`sites/folioviv/home/`).
 * `content/home-media.json` holds the names only, one per language and theme; `scripts/publish-home-media.mjs` writes it
 * from the folder of the takes. No media file enters git.
 */
import { z } from "zod";

import names from "../content/home-media.json";
import { MEDIA_CDN, type TourLocale } from "./tour";

export const HOME_PREFIX = "sites/folioviv/home/";
export const LOCALES = ["fr", "en"] as const satisfies readonly TourLocale[];
export const THEMES = ["light", "dark"] as const;
/** The recording behind each loop of the page: the name its files are published under. */
export const LOOP_NAMES = { phone: "phone-booking", web: "web-shop", mac: "mac-hours" } as const;
export const TRADES = ["coiffure", "entrainement", "promenade"] as const;
export type LoopId = keyof typeof LOOP_NAMES;
export type TradeId = (typeof TRADES)[number];

/** A published name: a file directly in the home folder, `<name>.<10 hex of its sha256>.<ext>`. */
function isPublishedName(key: string, ext: string): boolean {
  if (!key.startsWith(HOME_PREFIX)) {
    return false;
  }
  const file = key.slice(HOME_PREFIX.length);
  const [name, hash = "", extension, ...more] = file.split(".");
  return !file.includes("/") && !!name && /^[0-9a-f]{10}$/.test(hash) && extension === ext && more.length === 0;
}

const published = (ext: string) =>
  z.string().refine((key) => isPublishedName(key, ext), `expected ${HOME_PREFIX}<name>.<hash>.${ext}`);
const takes = <T extends z.ZodType>(take: T) => {
  const themes = z.strictObject({ light: take, dark: take });
  return z.strictObject({ fr: themes, en: themes });
};
const loop = takes(z.strictObject({ webm: published("webm"), mp4: published("mp4"), poster: published("jpg") }));
const still = takes(published("jpg"));

const homeMediaSchema = z.strictObject({
  loops: z.strictObject({ phone: loop, web: loop, mac: loop }),
  trades: z.strictObject({ coiffure: still, entrainement: still, promenade: still }),
  /** The merchant's phone take: not recorded yet. */
  merchant: loop.optional(),
});
export type HomeMedia = z.infer<typeof homeMediaSchema>;
export const parseHomeMedia = (data: unknown): HomeMedia => homeMediaSchema.parse(data);

// Parsed on first use: the publishing script imports this module to write the very file.
let repositoryFile: HomeMedia | undefined;
const homeMedia = () => (repositoryFile ??= parseHomeMedia(names));

const address = (key: string) => `${MEDIA_CDN}/${key}`;
type Loop = HomeMedia["loops"]["phone"][TourLocale]["light"];
const loopAddresses = ({ webm, mp4, poster }: Loop): Loop => ({
  webm: address(webm),
  mp4: address(mp4),
  poster: address(poster),
});
const bothThemes = (loops: HomeMedia["loops"]["phone"][TourLocale]) => ({
  light: loopAddresses(loops.light),
  dark: loopAddresses(loops.dark),
});

export const homeLoop = (id: LoopId, locale: TourLocale, media = homeMedia()) => bothThemes(media.loops[id][locale]);

export function tradeStill(id: TradeId, locale: TourLocale, media = homeMedia()) {
  const { light, dark } = media.trades[id][locale];
  return { light: address(light), dark: address(dark) };
}

export function merchantLoop(locale: TourLocale, media = homeMedia()) {
  return media.merchant ? bothThemes(media.merchant[locale]) : null;
}
