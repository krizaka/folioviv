import { describe, expect, it } from "vitest";

import { dayState, HINTED, homeDemo, homeWeek } from "./home-demo";
import { homeWords } from "./home-page";

describe("the club of the home (krizaka-internal#8849)", () => {
  it("offers six times in the order of the day, one already taken, and points at a free one", () => {
    for (const locale of ["fr", "en"] as const) {
      const { times, agenda, hinted } = homeDemo(locale, homeWords(locale).demo);
      expect(times).toHaveLength(6);
      expect(times.map((time) => time.id)).toEqual([...times.map((time) => time.id)].sort());
      expect(times.filter((time) => time.taken).map((time) => time.id)).toEqual([agenda[1]!.id]);
      expect(times.find((time) => time.id === hinted)?.taken).toBe(false);
      expect(hinted).toBe(HINTED);
    }
  });

  it("writes an hour as the reader's language does", () => {
    const label = (locale: "fr" | "en") => homeDemo(locale, homeWords(locale).demo).times[3]!.label;
    expect(label("fr").replaceAll(/\s/g, " ")).toBe("14 h 30");
    expect(label("en").replaceAll(/\s/g, " ")).toMatch(/^2:30 p\.m\.$/);
  });
});

describe("the week of the home", () => {
  it("opens every day, points at the last one, and counts the days offered in words", () => {
    const week = homeWeek("fr", homeWords("fr").hours);
    expect(week.days).toHaveLength(7);
    expect(week.hinted).toBe(week.days.at(-1)!.id);
    expect(week.offered.map(({ count, words }) => `${count} ${words}`.trim())).toEqual([
      "Aucun jour proposé cette semaine",
      "1 jour proposé cette semaine",
      ...[2, 3, 4, 5, 6, 7].map((n) => `${n} jours proposés cette semaine`),
    ]);
    expect(dayState(week, week.days.at(-1)!, false)).toBe("Dimanche, fermé");
    const english = homeWeek("en", homeWords("en").hours);
    expect(dayState(english, english.days[0]!, true)).toBe("Monday, open");
  });
});
