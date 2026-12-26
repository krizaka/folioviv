import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { TodayBanner } from "./TodayBanner";

const removed = new Date("2026-12-26T10:00:00Z");
const banner = (role: "owner" | "manager", ownerDetailsRemovedAt: Date | null, locale: "fr" | "en" = "en") =>
  renderToStaticMarkup(
    <TodayBanner locale={locale} shop={{ id: "s-1", ownerDetailsRemovedAt }} role={role} facts={null} actions={null} />,
  ).replaceAll("&#x27;", "'");

describe("what Today says to the owner whose page lost the details of a deleted account", () => {
  it.each([
    ["en", "The previous owner's account was deleted: what the page said about them was taken off."],
    ["fr", "Le compte de l’ancien propriétaire a été supprimé : ce que la page disait de cette personne a été retiré."],
  ] as const)("an owner reads it in %s, with the way to the page's settings", (locale, line) => {
    const html = banner("owner", removed, locale);
    expect(html).toContain(line);
    expect(html).toContain(`href="/${locale}/app/s-1/settings/`);
  });

  it("an owner whose page lost nothing reads nothing", () => {
    expect(banner("owner", null)).toBe("");
  });

  it("a manager, who may not change the page, is not asked", () => {
    expect(banner("manager", removed)).toBe("");
  });
});
