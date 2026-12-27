// @vitest-environment jsdom
import { KrizakaQueryProvider } from "@krizaka/query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { bindProduct } from "@/lib/brand";
import { I18nProvider, VocabularyProvider } from "@/lib/i18n-client";
import { type Played, stubMotion } from "@/lib/test-motion";
import type { TodayAppointment } from "@/lib/today";
import fr from "@/messages/fr.json";

import { type InvoiceRowView, InvoicesTable } from "./InvoicesTable";
import { ShopSession } from "./ShopSession";
import { TodayDay } from "./TodayDay";

vi.mock("@/app/actions/remember-shop", () => ({ rememberShop: () => Promise.resolve() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh() {}, replace() {}, push() {}, prefetch() {} }),
  usePathname: () => "/fr/app/s1/today",
  useSearchParams: () => new URLSearchParams(),
}));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const WORDS = bindProduct({ console: fr.console });

let host: HTMLElement;
let root: Root;
let played: readonly Played[];
beforeEach(() => {
  played = stubMotion();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

/** One read of the page: the server's answer drawn, as `router.refresh()` does. */
const read = (page: React.ReactNode) =>
  act(async () =>
    root.render(
      <I18nProvider locale="fr" messages={WORDS as never}>
        <KrizakaQueryProvider>
          <VocabularyProvider type="professional">
            <ShopSession locale="fr" shopId="s1" remembered>
              {page}
            </ShopSession>
          </VocabularyProvider>
        </KrizakaQueryProvider>
      </I18nProvider>,
    ),
  );
/** What the reader sees marked: the text of each row that carries the mark of a change. */
const marked = () =>
  [...host.querySelectorAll("[data-kz-arrive]")].map((el) => el.closest("li, tr")?.textContent ?? "outside a row");

/** jsdom lays nothing out: each row stands 40 px under the one before it. */
const layOut = () => {
  Element.prototype.getBoundingClientRect = function (this: Element) {
    const row = this.matches("tr, li") && this.parentElement;
    return new DOMRect(0, row ? [...row.children].indexOf(this) * 40 : 0, 600, 40);
  };
};
/** A browser starts the wash of a marked row again when the row is put elsewhere in the list: the rows whose new wash was ended. */
const restartWashes = () => {
  const ended: (string | null)[] = [];
  Element.prototype.getAnimations = function (this: Element) {
    const wash = { animationName: "kz-arrive-flash", currentTime: 0, finish: () => ended.push(this.textContent) };
    return this.matches("[data-kz-arrive]") ? [wash as unknown as CSSAnimation] : [];
  };
  return { ended };
};

const appointment = (id: string, client: string, patch: Partial<TodayAppointment> = {}): TodayAppointment => ({
  id,
  client,
  startsAt: `2026-10-23T1${id}:00:00.000Z`,
  endsAt: `2026-10-23T1${id}:30:00.000Z`,
  staff: "Léa",
  service: { fr: "Coupe", en: "Haircut" },
  serviceId: "s-cut",
  clientId: `c-${id}`,
  status: "booked",
  checkedInAt: null,
  priceCents: 3_500,
  category: "standard",
  ...patch,
});
const today = (appointments: TodayAppointment[], day = "2026-10-23") => (
  <TodayDay
    appointments={appointments}
    shop={{ timezone: "America/Toronto", registrant: true }}
    day={day}
    today="2026-10-23"
    nowIso="2026-10-23T12:30:00.000Z"
    selectedId={null}
    allow={{ clients: true, revenue: true }}
    title="Aujourd'hui"
    description=""
    dependants={false}
    board={null}
    period={7}
  />
);

describe("the owner's day, read again (krizaka-internal#8353)", () => {
  const DAY = [appointment("4", "Sofia Rossi"), appointment("5", "Jordan Lee")];

  it("marks the appointment that changed, and only that one", async () => {
    await read(today(DAY));
    expect(marked()).toEqual([]);
    await read(today([DAY[0]!, { ...DAY[1]!, checkedInAt: "2026-10-23T15:00:00.000Z" }]));
    expect(marked()).toEqual([expect.stringContaining("Jordan Lee")]);
  });

  it("marks nothing when the same day is read again, nor when another day is opened", async () => {
    await read(today(DAY));
    await read(today(structuredClone(DAY)));
    expect(marked()).toEqual([]);
    await read(today([appointment("6", "Camille Roy")], "2026-10-24"));
    expect(host.textContent).toContain("Camille Roy");
    expect(marked()).toEqual([]);
  });

  it("washes the appointment that moves, not the one that changed before it, and the rows slide", async () => {
    layOut();
    const washes = restartWashes();
    const arrived = { ...DAY[0]!, checkedInAt: "2026-10-23T14:00:00.000Z" };
    await read(today(DAY));
    await read(today([arrived, DAY[1]!]));
    expect(marked()).toEqual([expect.stringContaining("Sofia Rossi")]);
    await read(today([arrived, { ...DAY[1]!, startsAt: "2026-10-23T13:00:00.000Z" }]));
    expect(marked()).toEqual([expect.stringContaining("Jordan Lee"), expect.stringContaining("Sofia Rossi")]);
    expect(washes.ended).toEqual([expect.stringContaining("Sofia Rossi")]);
    expect(played.map(({ target }) => target.textContent)).toEqual([
      expect.stringContaining("Jordan Lee"),
      expect.stringContaining("Sofia Rossi"),
    ]);
  });
});

const invoice = (number: string, patch: Partial<InvoiceRowView> = {}): InvoiceRowView => ({
  id: `i-${number}`,
  number,
  client: "Camille Roy",
  issuedOn: "2026-10-01",
  dueOn: "2026-10-31",
  language: "fr",
  creditOf: null,
  subtotalCents: 10_000,
  gstCents: 500,
  qstCents: 998,
  totalCents: 11_498,
  paidCents: 0,
  superseded: false,
  ...patch,
});

describe("the invoices, read again (krizaka-internal#8353)", () => {
  // The late one comes first; paid, it goes back among the others: the order changes.
  const LATE = invoice("A-0001", { dueOn: "2026-10-15" });
  const DUE = invoice("A-0002");
  const invoices = (rows: InvoiceRowView[]) => <InvoicesTable invoices={rows} today="2026-10-23" />;
  const numbers = () => [...host.querySelectorAll("tbody a")].map((a) => a.textContent);

  it("marks the paid invoice alone, and the rows slide to their new place", async () => {
    layOut();
    await read(invoices([LATE, DUE]));
    expect(numbers()).toEqual(["A-0001", "A-0002"]);
    expect(marked()).toEqual([]);
    await read(invoices([{ ...LATE, paidCents: 11_498 }, DUE]));
    expect(numbers()).toEqual(["A-0002", "A-0001"]);
    expect(marked()).toEqual([expect.stringContaining("A-0001")]);
    expect(played.map(({ target, frames }) => [target.querySelector("a")?.textContent, frames[0]?.translate])).toEqual([
      ["A-0002", "0px 40px"],
      ["A-0001", "0px -40px"],
    ]);
  });

  it("marks no invoice that a filter had left out, then still marks the one that is paid", async () => {
    await read(invoices([]));
    await read(invoices([LATE]));
    await read(invoices([LATE, DUE]));
    expect(numbers()).toEqual(["A-0001", "A-0002"]);
    expect(marked()).toEqual([]);
    await read(invoices([LATE, { ...DUE, paidCents: 11_498 }]));
    expect(marked()).toEqual([expect.stringContaining("A-0002")]);
  });

  it("scrolls in the table's own box: at 1024 px the table is wider than its section, and every column stays reachable", async () => {
    await read(invoices([LATE, DUE]));
    expect(host.querySelector("table")?.parentElement?.className).toMatch(/\boverflow-x-auto\b/);
    expect(host.querySelector("table")?.closest(".relative")?.className, "a row that slides up shows no bar").toContain(
      "[&_div:has(>table)]:overflow-y-hidden",
    );
  });

  it("leaves the scroll to the table: a row that goes brings no scrollbar around it", async () => {
    await read(invoices([LATE, DUE]));
    const boxes: string[] = [];
    for (
      let el = host.querySelector("table")?.closest(".overflow-clip")?.parentElement;
      el && el !== host;
      el = el.parentElement
    ) {
      boxes.push(el.className);
    }
    expect(boxes.length).toBeGreaterThan(0);
    expect(boxes.join(" ")).not.toMatch(/overflow-(x-|y-)?(auto|scroll)/);
  });

  it("changes order at once under reduced motion, and still marks the paid one", async () => {
    played = stubMotion(true);
    layOut();
    await read(invoices([LATE, DUE]));
    await read(invoices([{ ...LATE, paidCents: 11_498 }, DUE]));
    expect(numbers()).toEqual(["A-0002", "A-0001"]);
    expect(played).toEqual([]);
    expect(marked()).toEqual([expect.stringContaining("A-0001")]);
  });
});
