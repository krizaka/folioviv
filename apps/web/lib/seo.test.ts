import { describe, expect, it } from "vitest";

import { shopImageUrl, shopInitials, shopJsonLd } from "./seo";

const shop = {
  name: "Pattes Saint-Henri",
  url: "https://pattes-saint-henri.folioviv.com/fr",
  description: "Toilettage doux, sur rendez-vous",
  area: "Saint-Henri, Montréal",
  windows: [
    { weekday: 1, startsAt: "09:00:00", endsAt: "17:00:00" },
    { weekday: 6, startsAt: "10:00:00", endsAt: "14:00:00" },
  ],
  pricesCents: [4500, 8000, 6000],
  rating: null,
  locale: "fr" as const,
};

describe("the structured data of a shop's page holds only what the page shows", () => {
  it("has no aggregateRating when the shop has no published review", () => {
    expect(shopJsonLd(shop)).not.toHaveProperty("aggregateRating");
  });

  it("carries the rating only when the page shows it (under the administrator's review rules)", () => {
    const ld = shopJsonLd({ ...shop, rating: { value: 4.6, count: 12 } });
    expect(ld.aggregateRating).toEqual({
      "@type": "AggregateRating",
      ratingValue: 4.6,
      reviewCount: 12,
    });
  });

  it("writes the name, the description, the area, the hours, the price range and the page's address", () => {
    expect(shopJsonLd(shop)).toEqual({
      "@context": "https://schema.org",
      "@type": "LocalBusiness",
      name: "Pattes Saint-Henri",
      url: "https://pattes-saint-henri.folioviv.com/fr",
      description: "Toilettage doux, sur rendez-vous",
      areaServed: "Saint-Henri, Montréal",
      openingHoursSpecification: [
        { "@type": "OpeningHoursSpecification", dayOfWeek: "Monday", opens: "09:00", closes: "17:00" },
        { "@type": "OpeningHoursSpecification", dayOfWeek: "Saturday", opens: "10:00", closes: "14:00" },
      ],
      priceRange: "45,00\u00a0$ – 80,00\u00a0$",
    });
  });

  it("leaves out a field that has no source on the page", () => {
    const ld = shopJsonLd({ ...shop, description: null, area: null, windows: [], pricesCents: [] });
    expect(Object.keys(ld).sort()).toEqual(["@context", "@type", "name", "url"]);
  });

  it("gives one price, not a range, when every service costs the same", () => {
    expect(shopJsonLd({ ...shop, pricesCents: [5000, 5000], locale: "en" }).priceRange).toBe("$50.00");
  });
});

describe("the shop's picture", () => {
  it("lives on the shop's own origin, in the page's language", () => {
    expect(shopImageUrl("https://pattes-saint-henri.folioviv.com", "pattes-saint-henri", "fr")).toBe(
      "https://pattes-saint-henri.folioviv.com/fr/s/pattes-saint-henri/og.png",
    );
  });

  it.each([
    ["Pattes Saint-Henri", "PS"],
    ["Cèdre", "C"],
    ["  l'atelier de  Léa ", "LD"],
  ])("draws the initials of %s as %s", (name, initials) => {
    expect(shopInitials(name)).toBe(initials);
  });
});
