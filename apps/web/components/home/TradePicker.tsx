"use client";

import { Tabs } from "@krizaka/ui/tabs";
import { useSyncExternalStore } from "react";

import { MediaCaption } from "./MediaCaption";
import { PlainFrame } from "./PlainFrame";
import { type ByTheme, ThemedStill } from "./ThemedLoop";

const WIDE = "(min-width: 64rem)";
const watchWide = (notify: () => void) => {
  const query = globalThis.matchMedia(WIDE);
  query.addEventListener("change", notify);
  return () => query.removeEventListener("change", notify);
};
/** From 64 rem the list stands beside its still (the arrows go up and down); below, and on the server, it lies above it. */
const useWide = () =>
  useSyncExternalStore(
    watchWide,
    () => globalThis.matchMedia(WIDE).matches,
    () => false,
  );

export interface Trade {
  id: string;
  name: string;
  /** Its name on a phone. */
  short: string;
  /** The one thing its page shows. */
  line: string;
  still: { takes: ByTheme<string>; alt: string; width: number; height: number };
}

/** Three trades, each with a still of the page the product sets up for it. The accent marks the picked one. */
export function TradePicker({
  trades,
  words,
}: Readonly<{ trades: readonly Trade[]; words: { label: string; platform: string; caption: string; note: string } }>) {
  const wide = useWide();
  return (
    <>
      {/* krizaka-internal#8032: `Tabs` has no trigger with a name and a line, and no orientation by width: these classes let the two lines stack. */}
      {/* @ephemeral: a glance at three examples, never an address to share (the validated page) */}
      <Tabs.Root
        defaultValue={trades[0]?.id}
        orientation={wide ? "vertical" : "horizontal"}
        className="gap-6 lg:gap-16"
      >
        <div className="grid content-start gap-6 lg:w-[19rem] lg:shrink-0">
          <Tabs.List aria-label={words.label}>
            {trades.map(({ id, name, short, line }) => (
              <Tabs.Trigger
                key={id}
                value={id}
                className="min-h-11 max-lg:flex-1 max-lg:px-2 lg:h-auto lg:flex-col lg:items-start lg:gap-1 lg:py-3 lg:pr-6 lg:text-left lg:text-base lg:whitespace-normal"
              >
                <span className="lg:hidden">{short}</span>
                <span className="hidden lg:block">{name}</span>
                <span className="hidden text-body-sm font-normal text-pretty text-fg-secondary lg:block">{line}</span>
              </Tabs.Trigger>
            ))}
          </Tabs.List>
          <p className="m-0 hidden text-body-sm text-pretty text-fg-secondary lg:block">{words.note}</p>
        </div>
        {trades.map(({ id, line, still }) => (
          <Tabs.Content key={id} value={id}>
            <figure className="m-0 grid content-start gap-4">
              {/* One fixed ratio for stills of two sizes: nothing moves when the trade changes. */}
              <PlainFrame className="aspect-video">
                <ThemedStill {...still} />
              </PlainFrame>
              <p className="m-0 text-body-md text-fg lg:hidden">{line}</p>
              <MediaCaption platform={words.platform}>{words.caption}</MediaCaption>
            </figure>
          </Tabs.Content>
        ))}
      </Tabs.Root>
      <p className="mt-6 mb-0 max-w-[64ch] text-body-sm text-pretty text-fg-secondary lg:hidden">{words.note}</p>
    </>
  );
}
