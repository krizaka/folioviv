import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { TodayBanner } from "./TodayBanner";

const removed = new Date("2026-12-26T10:00:00Z");
const banner = (
  role: "owner" | "manager",
  ownerDetailsRemovedAt: Date | null,
  { locale = "en", ownerTextsRemoved = false }: { locale?: "fr" | "en"; ownerTextsRemoved?: boolean } = {},
) =>
  renderToStaticMarkup(
    <TodayBanner
      locale={locale}
      shop={{ id: "s-1", ownerDetailsRemovedAt, ownerTextsRemoved }}
      role={role}
      facts={null}
      actions={null}
    />,
  ).replaceAll("&#x27;", "'");

describe("what Today says to the owner whose page lost the details of a deleted account", () => {
  it.each([
    ["en", "The previous owner's account was deleted: what the page said about them was taken off."],
    ["fr", "Le compte de l’ancien propriétaire a été supprimé : ce que la page disait de cette personne a été retiré."],
  ] as const)("an owner reads it in %s, with the way to the page's settings", (locale, line) => {
    const html = banner("owner", removed, { locale });
    expect(html).toContain(line);
    expect(html).toContain(`href="/${locale}/app/s-1/settings/`);
  });

  it.each([
    ["en", "The text of the Story section and the signatures on the wall may need to be written again."],
    ["fr", "Le texte de la section Histoire et les signatures du mur sont peut-être à réécrire."],
  ] as const)("adds in %s that texts may need to be written again, only when some were taken off", (locale, line) => {
    expect(banner("owner", removed, { locale, ownerTextsRemoved: true })).toContain(line);
    expect(banner("owner", removed, { locale })).not.toContain(line);
  });

  it("an owner whose page lost nothing reads nothing", () => {
    expect(banner("owner", null)).toBe("");
  });

  it("a manager, who may not change the page, is not asked", () => {
    expect(banner("manager", removed)).toBe("");
  });
});
