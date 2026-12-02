import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

// typescript:S6819 (krizaka-internal#5308): a native element carries the role, never an ARIA attribute on a div or p.
const FILES = [
  "admin/PriceEntryAdmin.tsx",
  "app/AccessNotes.tsx",
  "app/MondayBrief.tsx",
  "app/ReelsEditor.tsx",
  "boutique/ShopComposerPanel.tsx",
  "explore/ExploreView.tsx",
  "home/NeighbourhoodFeed.tsx",
  "pricing/PlannedFeatures.tsx",
] as const;

const REDUNDANT_ROLE = /role=["'](group|status|list|listitem)["']/;

describe("semantic HTML over ARIA roles", () => {
  it.each(FILES)("%s uses fieldset, output, ul and li instead of a role", (file) => {
    const source = readFileSync(join(__dirname, file), "utf8");
    expect(REDUNDANT_ROLE.test(source)).toBe(false);
  });
});
