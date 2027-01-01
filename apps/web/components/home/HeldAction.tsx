"use client";

import { StickyAction } from "@krizaka/ui/sticky-action";
import { type ReactNode, useEffect, useState } from "react";

/**
 * The page's action, held at the bottom of a phone once the first screen's own has left it, and put away again when the closing
 * panel shows the same action. `StickyAction` hides for the first; this adds the second, and keeps the bar away until the page
 * has looked, so it never flashes on a first screen.
 */
export function HeldAction({
  summary,
  first,
  last,
  children,
}: Readonly<{ summary: string; first: string; last: string; children: ReactNode }>) {
  const [away, setAway] = useState(true);
  useEffect(() => {
    const end = document.getElementById(last);
    if (!end) {
      return; // no closing panel, nothing says when to come: the bar stays away
    }
    const watch = new IntersectionObserver((entries) => setAway(entries.at(-1)!.isIntersecting), { threshold: 0.35 });
    watch.observe(end);
    return () => watch.disconnect();
  }, [last]);
  return (
    <div className="fv-held" data-away={away ? "" : undefined} inert={away}>
      <StickyAction summary={summary} hideWhileVisible={`#${first}`}>
        {children}
      </StickyAction>
    </div>
  );
}
