"use client";

import { ListShift } from "@krizaka/ui/beta/list-shift";
import { Card } from "@krizaka/ui/card";
import { OpeningHours } from "@krizaka/ui/opening-hours";
import { Switch } from "@krizaka/ui/switch";
import { useState } from "react";

import type { HomeWeekView } from "@/lib/home-demo";

const HEADING = "m-0 mb-3 font-display text-title-md font-semibold text-fg";

/** The shop's week on one side, the days its clients are offered on the other: a day switched off leaves the second list. */
export function HomeWeek({ view }: Readonly<{ view: HomeWeekView }>) {
  const { days, hours, offered, gone, yours, theirs } = view;
  const [closed, setClosed] = useState(() => new Set(days.filter((day) => !day.open).map((day) => day.id)));
  const shown = days.filter((day) => !closed.has(day.id));
  const toggle = (id: string, open: boolean) =>
    setClosed((before) => {
      const next = new Set(before);
      if (open) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  return (
    <div className="grid items-start gap-8 lg:grid-cols-2">
      <div>
        <h3 className={HEADING}>{yours}</h3>
        <Card.Root className="divide-y divide-border-subtle px-4 py-1">
          {days.map(({ id, label }) => (
            <Switch
              key={id}
              checked={!closed.has(id)}
              onCheckedChange={(open) => toggle(id, open)}
              description={closed.has(id) ? hours.closed : hours.open}
            >
              {label}
            </Switch>
          ))}
        </Card.Root>
      </div>
      <div>
        <h3 className={HEADING}>{theirs}</h3>
        <ListShift aria-live="polite">
          <OpeningHours
            open
            label={theirs}
            status={{ open: shown.length > 0, label: offered[shown.length]!, detail: gone }}
            days={shown.map(({ id, label }) => ({ id, label, hours: hours.open }))}
          />
        </ListShift>
      </div>
    </div>
  );
}
