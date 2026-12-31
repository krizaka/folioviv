"use client";

import { BookingPair } from "@krizaka/ui/beta/booking-pair";
import { Mascot } from "@krizaka/ui/mascots";
import { useState } from "react";

import type { HomeDemoView } from "@/lib/home-demo";

/** A client takes a time, the shop's agenda receives it, and the beaver says what just happened. */
export function HomeDemo({
  view,
  words,
}: Readonly<{ view: HomeDemoView; words: { before: string; after: string; note: string } }>) {
  const [taken, setTaken] = useState(false);
  return (
    <div className="grid w-full gap-4">
      <BookingPair {...view} onTake={() => setTaken(true)} />
      <div className="flex items-center gap-4">
        <Mascot bird="beaver" mood={taken ? "success" : "welcome"} size={88} className="shrink-0" />
        <div className="grid gap-1">
          <p className="m-0 text-body-md text-pretty text-fg">{taken ? words.after : words.before}</p>
          <p className="m-0 text-body-sm text-pretty text-fg-secondary">{words.note}</p>
        </div>
      </div>
    </div>
  );
}
