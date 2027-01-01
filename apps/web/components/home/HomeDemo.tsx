"use client";

import { CheckIcon } from "@krizaka/icons";
import { Button } from "@krizaka/ui/button";
import { Mascot } from "@krizaka/ui/mascots";
import { type RefObject, useEffect, useRef, useState } from "react";

import type { HomeDemoView, HomeTime } from "@/lib/home-demo";
import type { HomeWords } from "@/lib/home-page";
import { format } from "@/lib/i18n";

import { useStill } from "./use-still";

/** From this width the two sides stand next to each other; below, one shows at a time. The same number as home.css. */
const BESIDE = "(min-width: 900px)";
/** On a phone: how long the reader sees their time taken before the page passes to the coach's side, then before the row lands. */
const PASS_AFTER = 1150;
const LAND_AFTER = 380;
/** Next to each other, the row lands almost at once. */
const BESIDE_AFTER = 120;

const SIDES = ["client", "shop"] as const;
type Side = (typeof SIDES)[number];

/** The time the reader took, the side shown, and the row once it is in the agenda. */
function useBooking() {
  const still = useStill();
  const [mine, setMine] = useState<string | null>(null);
  const [landed, setLanded] = useState<string | null>(null);
  const [side, setSide] = useState<Side>("client");
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const forget = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };
  useEffect(() => forget, []);
  const later = (run: () => void, after: number) => timers.current.push(setTimeout(run, after));
  const land = (id: string) => {
    setSide("shop");
    setLanded(id);
  };
  const take = (id: string) => {
    forget();
    setMine(id);
    setLanded(null);
    if (still) {
      land(id);
      return;
    }
    const beside = globalThis.matchMedia(BESIDE).matches;
    later(
      () => {
        setSide("shop");
        later(() => setLanded(id), beside ? 0 : LAND_AFTER);
      },
      beside ? BESIDE_AFTER : PASS_AFTER,
    );
  };
  const again = () => {
    forget();
    setMine(null);
    setLanded(null);
    setSide("client");
  };
  return { mine, landed, side, setSide, take, again };
}

type Words = HomeWords["demo"];

/** The club's page, as Sam reads it: the times of the day, the taken one struck, and what was just booked. */
function ClientSide({
  view,
  words,
  mine,
  take,
  times,
}: Readonly<{
  view: HomeDemoView;
  words: Words["client"];
  mine: string | null;
  take: (id: string) => void;
  times: RefObject<HTMLUListElement | null>;
}>) {
  const taken = view.times.find((time) => time.id === mine);
  const label = (time: HomeTime) => (time.taken ? `${time.label}, ${words.taken}` : undefined);
  return (
    <div className="fv-side" data-of="client">
      <p className="fv-eyebrow">{words.eyebrow}</p>
      <h3>{words.shop}</h3>
      <p className="fv-service">{words.service}</p>
      <span className="fv-day">{words.day}</span>
      <ul ref={times} className="fv-times" aria-label={words.times}>
        {view.times.map((time) => (
          <li key={time.id}>
            <Button
              variant="ghost"
              type="button"
              className="fv-time"
              disabled={time.taken || time.id === mine}
              aria-label={label(time)}
              data-mine={time.id === mine ? "" : undefined}
              data-hint={mine === null && time.id === view.hinted ? "" : undefined}
              onClick={() => take(time.id)}
            >
              {time.label}
            </Button>
          </li>
        ))}
      </ul>
      <p className="fv-said">
        {taken ? (
          <>
            <span className="fv-check" aria-hidden>
              <CheckIcon />
            </span>
            <span>
              <b>{format(words.done[0]!, { time: taken.label })}</b> {words.done[1]}
            </span>
          </>
        ) : (
          words.rest
        )}
      </p>
    </div>
  );
}

/** The coach's agenda: the day's two lessons, and the reader's own at its place in the day once it has landed. */
function ShopSide({
  view,
  words,
  landed,
  again,
  title,
}: Readonly<{
  view: HomeDemoView;
  words: Words;
  landed: string | null;
  again: () => void;
  title: RefObject<HTMLHeadingElement | null>;
}>) {
  const { shop } = words;
  const rows = [
    ...view.agenda.map((row) => ({ ...row, fresh: false })),
    ...view.times.filter((time) => time.id === landed).map((time) => ({ ...time, who: shop.you, fresh: true })),
  ].sort((a, b) => a.id.localeCompare(b.id));
  return (
    <div className="fv-side" data-of="shop">
      <p className="fv-eyebrow">{shop.eyebrow}</p>
      <h3 ref={title} tabIndex={-1}>
        {shop.title}
      </h3>
      <ol className="fv-agenda">
        {rows.map((row) => (
          <li key={row.id} data-landed={row.fresh ? "" : undefined}>
            <time>{row.label}</time>
            <div>
              <b>{row.who}</b>
              <span>{shop.row}</span>
            </div>
            {row.fresh && <span className="fv-fresh">{shop.fresh}</span>}
          </li>
        ))}
      </ol>
      {landed !== null && (
        <>
          <div className="fv-quip">
            <Mascot bird="beaver" mood="success" size={64} className="shrink-0" aria-hidden />
            <p>
              {words.quip[0]}
              <small>{words.quip[1]}</small>
            </p>
          </div>
          <Button variant="ghost" type="button" className="fv-again" onClick={again}>
            {words.again}
          </Button>
        </>
      )}
    </div>
  );
}

/**
 * The reader is Sam: a free time pressed on the club's page lands in the coach's agenda, at its place in the day. On a phone one
 * side shows at a time and the page passes to the coach's by itself. A demonstration: it books nothing. The one-side view is to
 * move into `@krizaka/ui/beta/booking-pair`.
 */
export function HomeDemo({ view, words }: Readonly<{ view: HomeDemoView; words: Words }>) {
  const { mine, landed, side, setSide, take, again } = useBooking();
  const times = useRef<HTMLUListElement>(null);
  // « Another time » gives the keyboard back to the times, once their side is shown again: a hidden button takes no focus.
  const back = useRef(false);
  useEffect(() => {
    if (back.current && side === "client") {
      back.current = false;
      times.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
    }
  }, [side]);
  // The taken time's button is disabled, and on a phone its side leaves: the keyboard and a screen reader follow the booking to
  // the agenda's title, and the result is said from outside the two sides, so it is heard whichever one shows.
  const agenda = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (landed !== null) {
      agenda.current?.focus({ preventScroll: true });
    }
  }, [landed]);
  const booked = view.times.find((time) => time.id === landed);
  const another = () => {
    back.current = true;
    again();
  };
  return (
    <div className="fv-pair" data-side={side}>
      <fieldset className="fv-tabs">
        <legend className="sr-only">{words.sides}</legend>
        {SIDES.map((one) => (
          <Button variant="ghost" key={one} type="button" aria-pressed={side === one} onClick={() => setSide(one)}>
            {words[one].tab}
          </Button>
        ))}
      </fieldset>
      <div className="fv-view">
        <div className="fv-rail">
          <ClientSide view={view} words={words.client} mine={mine} take={take} times={times} />
          <ShopSide view={view} words={words} landed={landed} again={another} title={agenda} />
        </div>
      </div>
      <p className="sr-only" aria-live="polite">
        {booked && `${format(words.client.done[0]!, { time: booked.label })} ${words.client.done[1]}`}
      </p>
      <p className="fv-note">{words.note}</p>
    </div>
  );
}
