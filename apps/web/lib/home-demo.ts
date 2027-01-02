import { getDateTimeFormat } from "@krizaka/intl";

import { INTL_LOCALE } from "./format";
import type { HomeWords } from "./home-page";
import { format, type Locale } from "./i18n";

/** The demonstration club's Thursday, all fictional: any date does, only its hours are shown. */
const DAY = "2027-03-18";
const TIME_ZONE = "America/Toronto";
const at = (hour: string) => `${DAY}T${hour}:00-04:00`;

/** The six times of the day; one is taken before the reader comes. */
const TIMES = ["10:30", "11:30", "13:00", "14:30", "15:15", "16:00"] as const;
const TAKEN = "11:30";
/** The lesson already in the agenda before the day's first free time. */
const EARLIER = "09:00";
/** The free time the page points at, until the reader presses one. */
export const HINTED = "14:30";

export interface HomeTime {
  /** The hour on the clock (`14:30`): the key of the time, and what orders the agenda. */
  id: string;
  /** The hour in the reader's language (« 14 h 30 », `2:30 p.m.`). */
  label: string;
  taken: boolean;
}
export interface HomeLesson {
  id: string;
  label: string;
  who: string;
}
export interface HomeDemoView {
  times: HomeTime[];
  /** What is in the coach's agenda when the page opens, in the order of the day. */
  agenda: HomeLesson[];
  hinted: string;
}

/** What the live booking of the home shows, in the reader's language: the club's free times and its coach's agenda. */
export function homeDemo(locale: Locale, words: HomeWords["demo"]): HomeDemoView {
  const clock = getDateTimeFormat(INTL_LOCALE[locale], { hour: "numeric", minute: "2-digit", timeZone: TIME_ZONE });
  const label = (hour: string) => clock.format(new Date(at(hour)));
  return {
    times: TIMES.map((id) => ({ id, label: label(id), taken: id === TAKEN })),
    agenda: [
      { id: EARLIER, label: label(EARLIER), who: words.shop.first },
      { id: TAKEN, label: label(TAKEN), who: words.shop.second },
    ],
    hinted: HINTED,
  };
}

export interface HomeDay {
  id: string;
  /** « Lundi », read with the day's state; « Lun », among the days offered; « L », on the day's own button. */
  name: string;
  short: string;
  letter: string;
}
export interface HomeWeekView {
  days: HomeDay[];
  /** The day the page points at: the one its title closes. */
  hinted: string;
  /** What the client's side says, by number of days offered: none, one, two… Each is the count, then the words after it. */
  offered: { count: string; words: string }[];
  state: { open: string; closed: string };
  yours: string;
  theirs: string;
  tip: string;
}

/** `{count} days offered` as the count and what follows it, so the page can set the count apart. */
function counted(sentence: string, count: number) {
  const [, words = ""] = sentence.split("{count}");
  return sentence.includes("{count}") ? { count: String(count), words: words.trim() } : { count: "", words: sentence };
}

/** The week of the hours section: every day open when the reader comes. */
export function homeWeek(locale: Locale, words: HomeWords["hours"]): HomeWeekView {
  const plural = new Intl.PluralRules(INTL_LOCALE[locale]);
  const { days, short, letters, offered, open, closed, yours, theirs, tip } = words;
  return {
    days: days.map((name, n) => ({ id: `day-${n + 1}`, name, short: short[n]!, letter: letters[n]! })),
    hinted: `day-${days.length}`,
    offered: [
      counted(offered.none, 0),
      ...days.map((_, n) => counted(plural.select(n + 1) === "one" ? offered.one : offered.other, n + 1)),
    ],
    state: { open, closed },
    yours,
    theirs,
    tip,
  };
}

/** A day with its state, as a screen reader says it: « Dimanche, fermé ». */
export const dayState = (view: HomeWeekView, day: HomeDay, open: boolean): string =>
  format(open ? view.state.open : view.state.closed, { day: day.name });
