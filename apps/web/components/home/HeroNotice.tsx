"use client";

import { CheckIcon } from "@krizaka/icons";
import { useEffect, useState } from "react";

import { useStill } from "./use-still";

/** How long the first booking stays before the second takes its place. */
const NEXT_AFTER = 4600;

export interface Notice {
  title: string;
  detail: string;
}

/**
 * The booking that lands on the photo while the coach teaches: one drops in, then a second takes its place, once. Under reduced
 * motion the first one stays. Decoration of the photo: it is not announced, a fictional booking is no news to a screen reader. To move into `@krizaka/ui` with the cover it sits on.
 */
export function HeroNotice({ notices }: Readonly<{ notices: readonly Notice[] }>) {
  const still = useStill();
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (still || notices.length < 2) {
      return;
    }
    const timer = setTimeout(() => setShown(1), NEXT_AFTER);
    return () => clearTimeout(timer);
  }, [still, notices.length]);
  const { title, detail } = notices[shown]!;
  return (
    <div className="fv-notice-place">
      <div key={shown} className="fv-notice" data-swap={shown > 0 ? "" : undefined}>
        <span className="fv-check" aria-hidden>
          <CheckIcon />
        </span>
        <span>
          <b>{title}</b>
          <span className="fv-notice-when">{detail}</span>
        </span>
      </div>
    </div>
  );
}
