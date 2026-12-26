import { describe, expect, it } from "vitest";

import { writersAfter } from "./text-writers";

const before = { texts: { bioFr: "Bonjour", bioEn: "Hello", publicPhone: "514" }, by: { bioFr: "first" } };

describe("who last wrote a text", () => {
  it("gives a changed text to whoever saves, and leaves one sent again as it was to its writer, or to none", () => {
    expect(writersAfter([before], { bioFr: "Bonjour", bioEn: "Hi", publicPhone: "514" }, "second")).toEqual({
      bioFr: "first",
      bioEn: "second",
    });
  });

  it("a text put back as an earlier save had it keeps the writer of that save", () => {
    const draft = { texts: { bioFr: "Bonjours" }, by: { bioFr: "second" } };
    expect(writersAfter([draft, before], { bioFr: "Bonjour", bioEn: "Hello" }, "second")).toEqual({ bioFr: "first" });
  });

  it.each([null, undefined, ""])("keeps no writer for a text emptied with %o", (empty) => {
    expect(writersAfter([before], { bioFr: empty }, "second")).toEqual({});
  });

  it("a seed, which writes for no account, records nobody", () => {
    expect(writersAfter([before], { bioFr: "Autre", bioEn: "Hello" }, null)).toEqual({});
  });
});
