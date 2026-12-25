"use client";

import { StillLoop, type StillLoopProps } from "@krizaka/ui/pausable-loop";
import { type ReactNode, useSyncExternalStore } from "react";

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
/** The theme in force; the server cannot know it, and says null. */
const useThemeInForce = () => useSyncExternalStore<Theme | null>(watchRoot, themeInForce, () => null);

const HIDDEN_IN_THE_OTHER: ByTheme<string> = { light: "dark:hidden", dark: "light:hidden" };

/**
 * A picture that exists in two takes. The server sends both and the style sheet shows the right one, so the first paint never
 * flashes. Hiding is not enough after that (a hidden recording still loads): once hydrated, only the take in force stays.
 */
function InTheme({ take }: Readonly<{ take: (theme: Theme) => ReactNode }>) {
  const inForce = useThemeInForce();
  return THEMES.filter((theme) => inForce === null || inForce === theme).map((theme) => (
    <div key={theme} className={HIDDEN_IN_THE_OTHER[theme]}>
      {take(theme)}
    </div>
  ));
}

/** A recording over its still, in the page's theme: muted, paused by its own control, the still alone under reduced motion. */
export function ThemedLoop({
  takes,
  ...loop
}: Readonly<
  { takes: ByTheme<{ webm: string; mp4: string; poster: string }> } & Omit<StillLoopProps, "poster" | "sources">
>) {
  return (
    <InTheme
      take={(theme) => {
        const { poster, ...sources } = takes[theme];
        return <StillLoop {...loop} poster={poster} sources={sources} />;
      }}
    />
  );
}

/** A still in the page's theme, filling its frame from the top. */
export function ThemedStill({
  takes,
  alt,
  width,
  height,
}: Readonly<{ takes: ByTheme<string>; alt: string; width: number; height: number }>) {
  return (
    <InTheme
      take={(theme) => (
        <img
          src={takes[theme]}
          alt={alt}
          width={width}
          height={height}
          loading="lazy"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover object-top"
        />
      )}
    />
  );
}
