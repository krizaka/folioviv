import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { OwnerDetailsNotice } from "./OwnerDetailsNotice";

describe("the line shown to the owner who receives a shop", () => {
  it.each([
    ["fr", "Complétez la page de votre boutique"],
    ["en", "Complete your shop's page"],
  ] as const)("in %s, says what was removed and leads to the page's settings", (locale, title) => {
    const html = renderToStaticMarkup(
      <OwnerDetailsNotice locale={locale} href={`/${locale}/app/s-1/settings/page`} texts={false} />,
    );
    expect(html.replaceAll("&#x27;", "'")).toContain(title);
    expect(html).toContain(`href="/${locale}/app/s-1/settings/page"`);
  });
});
