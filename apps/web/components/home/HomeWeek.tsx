"use client";

import { CheckIcon } from "@krizaka/icons";
import { Button } from "@krizaka/ui/button";
import { useState } from "react";

import { dayState, type HomeWeekView } from "@/lib/home-demo";

/**
 * The shop's seven days on one side, the days its clients are offered on the other: a day pressed closes, and leaves the second
 * list. To move into `@krizaka/ui` as its own block.
 */
export function HomeWeek({ view }: Readonly<{ view: HomeWeekView }>) {
  const { days, offered, yours, theirs, tip } = view;
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  const [touched, setTouched] = useState(false);
  const open = days.filter((day) => !closed.has(day.id));
  const { count, words } = offered[open.length]!;
  const toggle = (id: string) => {
    setTouched(true);
    setClosed((before) => {
      const next = new Set(before);
      if (!next.delete(id)) {
        next.add(id);
      }
      return next;
    });
  };
  return (
    <div className="fv-hours">
      <div>
        <fieldset className="fv-week">
          <legend className="sr-only">{yours}</legend>
          {days.map((day) => (
            <Button
              variant="ghost"
              key={day.id}
              type="button"
              className="fv-weekday"
              aria-pressed={!closed.has(day.id)}
              aria-label={dayState(view, day, !closed.has(day.id))}
              data-hint={!touched && day.id === view.hinted ? "" : undefined}
              onClick={() => toggle(day.id)}
            >
              {day.letter}
              <span className="fv-check" aria-hidden>
                <CheckIcon />
              </span>
            </Button>
          ))}
        </fieldset>
        <p className="fv-note">{tip}</p>
      </div>
      <div className="fv-sees">
        <p className="fv-eyebrow">{theirs}</p>
        <p className="fv-count" aria-live="polite">
          {count && <b key={count}>{count}</b>} {words}
        </p>
        <ul className="fv-offered" aria-label={theirs}>
          {open.map((day) => (
            <li key={day.id}>{day.short}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
