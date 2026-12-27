import type { NextAction } from "@folioviv/core";
import type { ShopRole } from "@folioviv/db";

import { BriefBanner } from "@/components/app/BriefBanner";
import { OwnerDetailsNotice } from "@/components/app/OwnerDetailsNotice";
import { WhatToDoNow } from "@/components/app/WhatToDoNow";
import type { Locale } from "@/lib/i18n";
import { may } from "@/lib/member-shop";
import { shopRoutes } from "@/lib/routes";

/** What Today says above the agenda: the page to complete after an owner's account was deleted, the Monday brief, « Que faire maintenant ». Nothing when none has something to say. */
export function TodayBanner({
  locale,
  shop,
  role,
  facts,
  actions,
}: Readonly<{
  locale: Locale;
  shop: { id: string; ownerDetailsRemovedAt: Date | null; ownerTextsRemoved: boolean };
  role: ShopRole;
  /** How many facts the brief holds; null for who may not read it. */ facts: number | null;
  actions: readonly NextAction[] | null;
}>) {
  const routes = shopRoutes(locale, shop.id);
  const toComplete = shop.ownerDetailsRemovedAt !== null && may(role, "settings");
  return (
    <>
      {toComplete ? <OwnerDetailsNotice locale={locale} href={routes.setup} texts={shop.ownerTextsRemoved} /> : null}
      {facts === null ? null : <BriefBanner count={facts} href={routes.brief} />}
      {actions ? <WhatToDoNow actions={actions} locale={locale} routes={routes} /> : null}
    </>
  );
}
