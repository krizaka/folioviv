import { type ShopType, shopTypeOf } from "@folioviv/core";
import type { PublicShop } from "@folioviv/db";

import { formatMoney } from "@/lib/format";
import { type Locale, translator } from "@/lib/i18n";
import { isOnQuote } from "@/lib/service-price";

/**
 * What a client asks first on a shop's page — where, how much, when — and what happens after booking (krizaka-internal#8249).
 * Every line comes from the shop's own data or from something the product does; a missing fact has no row. Pure.
 */

/** One row, in the shape `HeroSection`'s `answers` reads. */
export interface ShopAnswer {
  id: "where" | "price" | "when";
  term: string;
  value: string;
  details?: string;
}

export interface ShopStep {
  id: "choose" | "receipt" | "report" | "invoice";
  title: string;
  text: string;
}

type T = ReturnType<typeof translator>;
type PricedService = { priceCents: number; priceVaries: boolean; durationMinutes: number };

const NBSP = "\u00a0";
/** The trades that go to their client: what they answer to « where » is the areas they serve, not a place of their own. */
const GOES_TO_CLIENT: readonly ShopType[] = ["pets", "cleaning"];
/** Up to four areas are named; from five, the first three and how many are left (never « and 1 other »). */
const NAMED_AREAS = 4;
/** Up to an hour and a half reads in minutes, as the service rows say it; a longer range reads in hours. */
const LONGEST_IN_MINUTES = 90;

const tradeOf = (page: PublicShop) => shopTypeOf(page.shop.businessType, page.pageConfig?.shopType);

function areasLabel(names: readonly string[], t: T): string {
  if (names.length <= NAMED_AREAS) {
    return names.join(", ");
  }
  const named = names.slice(0, NAMED_AREAS - 1);
  return t("console.shopPage.answers.moreAreas", { areas: named.join(", "), count: names.length - named.length });
}

function whereOf(page: PublicShop, t: T): string | null {
  if (!GOES_TO_CLIENT.includes(tradeOf(page))) {
    return page.shop.area || null;
  }
  return areasLabel(
    page.zones.map((zone) => zone.name),
    t,
  );
}

/** « 18 $ », « 45,50 $ »: whole dollars carry no cents on the first screen. */
function shortMoney(cents: number, locale: Locale): string {
  const full = formatMoney(cents, locale);
  return cents % 100 ? full : full.replace(/[.,]00(?!\d)/, "");
}

function hoursLabel(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [h ? `${h}${NBSP}h` : "", rest ? `${rest}${NBSP}min` : ""].filter(Boolean).join(" ");
}

function durationsLabel(services: readonly PricedService[], t: T): string {
  const minutes = services.map((service) => service.durationMinutes);
  const [shortest, longest] = [Math.min(...minutes), Math.max(...minutes)];
  if (longest > LONGEST_IN_MINUTES) {
    if (shortest === longest) {
      return hoursLabel(longest);
    }
    return t("console.shopPage.answers.range", { from: hoursLabel(shortest), to: hoursLabel(longest) });
  }
  const to = `${longest}${NBSP}min`;
  return shortest === longest ? to : t("console.shopPage.answers.range", { from: String(shortest), to });
}

const freeLabel = (count: number, t: T): string =>
  count === 1 ? t("console.shopPage.answers.freeOne") : t("console.shopPage.answers.freeMany", { count });

/** The lowest price a client can pay, « from » unless every service costs the same; the free services are counted beside it. */
function priceOf(
  services: readonly PricedService[],
  locale: Locale,
  t: T,
): Pick<ShopAnswer, "value" | "details"> | null {
  const listed = services.filter((service) => !isOnQuote(service));
  if (!listed.length) {
    return null;
  }
  const durations = durationsLabel(services, t);
  const paid = listed.filter((service) => service.priceCents > 0);
  if (!paid.length) {
    // A free first call beside work on quote is not a free shop: no price is told, the services say it one by one.
    if (listed.length < services.length) {
      return null;
    }
    return { value: t("console.shopPage.free"), details: durations };
  }
  const lowest = Math.min(...paid.map((service) => service.priceCents));
  const price = shortMoney(lowest, locale);
  const onePrice = services.every((service) => service.priceCents === lowest && !service.priceVaries);
  const free = listed.length - paid.length;
  return {
    value: onePrice ? price : t("console.shopPage.answers.fromPrice", { price }),
    details: free ? `${durations} · ${freeLabel(free, t)}` : durations,
  };
}

export function shopAnswers(input: {
  page: PublicShop;
  /** The first free time (`nextFreeTimeOf`), when there is one. */
  nextTime: { label: string } | undefined;
  locale: Locale;
}): ShopAnswer[] {
  const { page, nextTime, locale } = input;
  const t = translator(locale);
  const where = whereOf(page, t);
  const price = priceOf(page.services, locale, t);
  return [
    ...(where ? [{ id: "where" as const, term: t("console.shopPage.answers.where"), value: where }] : []),
    ...(price ? [{ id: "price" as const, term: t("console.shopPage.answers.price"), ...price }] : []),
    ...(nextTime
      ? [
          {
            id: "when" as const,
            term: t("console.shopPage.answers.when"),
            value: nextTime.label,
            details: t("console.shopPage.nextFreeTime"),
          },
        ]
      : []),
  ];
}

/**
 * Three steps, each something the product does: the times are the real ones (`listSlots`), the receipt leaves at the booking
 * (`booking-receipt.ts`), then a walker sends a report (`sendWalkReport`) and any other shop an invoice (`sendInvoiceMail`).
 * No reminder is promised: its template exists, no code sends it.
 */
export function shopSteps(page: PublicShop, locale: Locale): ShopStep[] {
  if (!page.services.length) {
    return [];
  }
  const t = translator(locale);
  const invoiceText = page.shop.registrant
    ? t("console.shopPage.steps.invoiceTaxes")
    : t("console.shopPage.steps.invoiceText");
  return [
    { id: "choose", title: t("console.shopPage.steps.choose"), text: t("console.shopPage.steps.chooseText") },
    { id: "receipt", title: t("console.shopPage.steps.receipt"), text: t("console.shopPage.steps.receiptText") },
    tradeOf(page) === "pets"
      ? { id: "report", title: t("console.shopPage.steps.report"), text: t("console.shopPage.steps.reportText") }
      : { id: "invoice", title: t("console.shopPage.steps.invoice"), text: invoiceText },
  ];
}
