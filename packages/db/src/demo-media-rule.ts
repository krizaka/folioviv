/**
 * What a demo shop's page may show (krizaka-internal#8242): the work, the place or the person, from the demo folder of the media CDN. Never a capture of
 * our own app (the product tour) and never another product's picture, which both live under `sites/` too.
 */
export const DEMO_MEDIA = "https://krizaka-assets.b-cdn.net/sites/folioviv/demo";

export const isDemoMedia = (url: string): boolean => url.startsWith(`${DEMO_MEDIA}/`);

/** A file of one of our sites that is not a demo shop's. An owner's own upload is never one: it is not kept under `sites/`. */
export const isBorrowedMedia = (url: string): boolean =>
  new URL(url).pathname.startsWith("/sites/") && !isDemoMedia(url);
