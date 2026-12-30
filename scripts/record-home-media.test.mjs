import { describe, expect, it } from "vitest";

import { TRADES, withoutWaits, WORDS } from "./record-home-media.mjs";

describe("the recorder of the home's takes", () => {
  it("cuts a wait to the longest pause kept, and leaves the rest of the timing as it was", () => {
    const frames = [0, 0.1, 5.1, 5.2, 6.2].map((t) => ({ t, data: "" }));
    const times = withoutWaits(frames).map((frame) => Number(frame.t.toFixed(3)));
    expect(times).toEqual([0, 0.1, 1.6, 1.7, 2.7]);
  });

  it("has words in both languages and a still for each trade of the home", () => {
    expect(Object.keys(WORDS)).toEqual(["fr", "en"]);
    expect(Object.keys(TRADES)).toEqual(["coiffure", "entrainement", "promenade"]);
  });
});
