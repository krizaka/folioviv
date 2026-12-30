import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const firstThemes = (source: string) =>
  [...source.matchAll(/<(Theme\w+) defaultMode="(\w+)"/g)].map(([, component, mode]) => `${component}: ${mode}`);

describe("a reader who has not chosen a theme (krizaka-internal#8074)", () => {
  it("the first theme is the system's", () => {
    // The script paints it, the provider keeps it: a layout where the two differ flashes at hydration.
    expect(firstThemes(read("../app/[locale]/layout.tsx"))).toEqual(["ThemeScript: system", "ThemeProvider: system"]);
    expect(firstThemes(read("../app/global-not-found.tsx"))).toEqual(["ThemeScript: system"]);
  });
});
