import localFont from "next/font/local";

/**
 * The faces a shop's first screen draws (the text sans and the product display), loaded by `next/font` instead of the plain
 * `@font-face` of `@krizaka/fonts`: preloaded with the page, `display: swap` (the face is used as soon as it arrives, on a first visit
 * too) and a fallback whose metrics are computed from the file, so the swap hardly moves the page (krizaka-internal#8710, held by
 * `e2e/journeys/fonts.critical.mjs`). The files are the package's own, never copies.
 */
export const shopSans = localFont({
  src: "../node_modules/@krizaka/fonts/files/web/atkinson-hyperlegible-next-latin-wght.woff2",
  weight: "400 700",
  display: "swap",
  adjustFontFallback: "Arial",
  variable: "--kz-shop-font-sans",
});

export const shopDisplay = localFont({
  src: "../node_modules/@krizaka/fonts/files/web/plus-jakarta-sans-latin-wght.woff2",
  weight: "500 800",
  display: "swap",
  adjustFontFallback: "Arial",
  variable: "--kz-shop-font-display",
});
