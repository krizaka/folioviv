"use client";

import { StillLoop, type StillLoopProps } from "@krizaka/ui/pausable-loop";
import { useSyncExternalStore } from "react";

const THEMES = ["light", "dark"] as const;
type Theme = (typeof THEMES)[number];
/** One file, or one set of files, per theme. */
export type ByTheme<T> = Readonly<Record<Theme, T>>;

// krizaka-internal#8032: @krizaka/ui/theme gives the chosen mode (`useTheme`), not the theme in force; its script sets `html.light`, read here.
const watchRoot = (notify: () => void) => {
  const observer = new MutationObserver(notify);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
};
const themeInForce = (): Theme => (document.documentElement.classList.contains("light") ? "light" : "dark");
/** The class of a take: drawn in its own theme only (the light one is the default, the dark variant swaps them). */
const shownIn = (theme: Theme) => (theme === "dark" ? "hidden dark:block" : "dark:hidden");

/**
 * The takes to draw. The server cannot know the theme: it sends both and the style sheet shows the right one, so the first
 * paint never flashes. Hiding is not enough after that (a hidden recording still loads): once hydrated, only the take of the
 * theme in force stays.
 */
function useTakesShown(): readonly Theme[] {
  const inForce = useSyncExternalStore<Theme | null>(watchRoot, themeInForce, () => null);
  return inForce ? [inForce] : THEMES;
}

/** A recording over its still, in the page's theme: muted, paused by its own control, the still alone under reduced motion. */
export function ThemedLoop({
  takes,
  ...loop
}: Readonly<
  { takes: ByTheme<{ webm: string; mp4: string; poster: string }> } & Omit<StillLoopProps, "poster" | "sources">
>) {
  return useTakesShown().map((theme) => {
    const { poster, webm, mp4 } = takes[theme];
    return (
      <div key={theme} className={shownIn(theme)}>
        <StillLoop {...loop} poster={poster} sources={{ webm, mp4 }} />
      </div>
    );
  });
}

/** A still in the page's theme, filling its frame from the top. */
export function ThemedStill({
  takes,
  alt,
  width,
  height,
}: Readonly<{ takes: ByTheme<string>; alt: string; width: number; height: number }>) {
  return useTakesShown().map((theme) => (
    <div key={theme} className={shownIn(theme)}>
      <img
        src={takes[theme]}
        alt={alt}
        width={width}
        height={height}
        loading="lazy"
        decoding="async"
        className="absolute inset-0 h-full w-full object-cover object-top"
      />
    </div>
  ));
}
