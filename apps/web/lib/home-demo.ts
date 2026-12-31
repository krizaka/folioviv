import { getDateTimeFormat } from "@krizaka/intl";
import type { BookingAppointment, BookingPairLabels, BookingTime } from "@krizaka/ui/beta/booking-pair";

import { INTL_LOCALE } from "./format";
import type { HomeWords } from "./home-page";
import { format, getDictionary, type Locale } from "./i18n";

/** The demonstration salon's day, all fictional: any date does, only its hours are shown. */
const DAY = "2027-03-16";
const TIME_ZONE = "America/Toronto";
const at = (hour: string) => `${DAY}T${hour}:00-04:00`;

/** The length of the salon's service, as the seeded demo shop has it (held by home-demo.test.ts). */
const DEMO_MINUTES = 30;
/** The six times of the day; one is taken before the reader comes. */
const TIMES = ["10:30", "11:30", "13:00", "14:30", "15:15", "16:00"] as const;
const TAKEN = "11:30";
/** The time the page takes by itself, once, when nobody pressed one. */
export const SHOWN = "13:00";

const ending = (start: string) => new Date(Date.parse(start) + DEMO_MINUTES * 60_000).toISOString();

export interface HomeDemoView {
  times: BookingTime[];
  agenda: BookingAppointment[];
  shows: string;
  locale: string;
  timeZone: string;
  labels: BookingPairLabels;
}

/** What the live booking of the home shows, in the reader's language: the salon's free times and its agenda. */
export function homeDemo(locale: Locale, words: HomeWords["demo"]): HomeDemoView {
  const clock = getDateTimeFormat(INTL_LOCALE[locale], {
    hour: "numeric",
    minute: "2-digit",
    timeZone: TIME_ZONE,
  });
  return {
    times: TIMES.map((time) => ({
      id: time,
      label: clock.format(new Date(at(time))),
      disabled: time === TAKEN,
      row: { start: at(time), end: ending(at(time)), title: words.service, description: words.client },
    })),
    agenda: [
      { id: "first", start: at("09:00"), end: ending(at("09:00")), ...words.first },
      { id: "second", start: at(TAKEN), end: ending(at(TAKEN)), ...words.second },
    ],
    shows: SHOWN,
    locale: INTL_LOCALE[locale],
    timeZone: TIME_ZONE,
    labels: {
      shop: words.shop,
      service: format(words.line, { service: words.service, minutes: DEMO_MINUTES }),
      day: words.day,
      times: words.times,
      taken: words.taken,
      full: noTimes(locale),
      agenda: words.agenda,
      added: words.added,
    },
  };
}

/** What a shop's page says when it has no time to offer: the product's own sentence. */
const noTimes = (locale: Locale) => getDictionary(locale).console.shopPage.noTimes;

/** The week of the hours section: open from Monday to Saturday when the reader comes. */
const OPEN_DAYS = 6;

export interface HomeWeekView {
  days: { id: string; label: string; open: boolean }[];
  hours: { open: string; closed: string };
  /** What the client's side says, by number of days offered: none, one, two… */
  offered: string[];
  gone: string;
  yours: string;
  theirs: string;
}

export function homeWeek(locale: Locale, words: HomeWords["hours"]): HomeWeekView {
  const plural = new Intl.PluralRules(INTL_LOCALE[locale]);
  const { days, open, closed, gone, yours, theirs } = words;
  return {
    days: days.map((label, n) => ({ id: `day-${n + 1}`, label, open: n < OPEN_DAYS })),
    hours: { open, closed },
    offered: [
      noTimes(locale),
      ...days.map((_, n) =>
        format(plural.select(n + 1) === "one" ? words.offered.one : words.offered.other, { count: n + 1 }),
      ),
    ],
    gone,
    yours,
    theirs,
  };
}
