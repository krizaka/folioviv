import { DEMO_SHOPS } from "@folioviv/db";
import { describe, expect, it } from "vitest";

import { homeDemo } from "./home-demo";
import { homeWords } from "./home-page";

describe("the salon of the home (krizaka-internal#8651)", () => {
  it("sells the service of the seeded demo shop, at its own length", () => {
    const salon = DEMO_SHOPS.find(({ shop }) => shop.slug === "cedre-ciseaux");
    const { demo } = homeWords("fr");
    const service = salon?.services.find(({ nameFr }) => nameFr === demo.service);
    expect(service?.nameEn).toBe(homeWords("en").demo.service);
    for (const { row } of homeDemo("fr", demo).times) {
      const minutes = (Date.parse(row.end ?? "") - Date.parse(row.start)) / 60_000;
      expect(minutes).toBe(service?.durationMinutes);
    }
  });
});
