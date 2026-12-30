// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { DayView } from "@/lib/storefront";
import { type Played, slidesFrom, stubMotion } from "@/lib/test-motion";

import { ShopSlots } from "./ShopSlots";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const day = (id: string): DayView => {
  const slot = { id: `${id}T14:00:00.000Z`, label: "10 h", href: `/book?start=${id}` };
  return { id, label: id, sub: id, slots: [slot], groups: [{ id: "morning", label: "Matin", slots: [slot] }] };
};
const LABELS = { label: "Heures", empty: "Aucune heure", previous: "Avant", today: "Cette semaine", next: "Après" };

let host: HTMLElement;
let root: Root;
let played: readonly Played[];
async function open(reducedMotion = false, days = [day("2026-10-20"), day("2026-10-27")]) {
  played = stubMotion(reducedMotion);
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () => root.render(<ShopSlots days={days} labels={LABELS} locale="fr-CA" />));
}
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

const weekButton = (name: string) => host.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!;
async function press(name: string) {
  weekButton(name).focus();
  await act(async () => weekButton(name).click());
}
const times = () => [...host.querySelectorAll("a")].map((a) => a.getAttribute("href"));

describe("the free times change week (krizaka-internal#8353)", () => {
  it("come from the right going forward, and from the left going back; the week's buttons keep the focus", async () => {
    await open();
    await press("Après");
    expect(times()).toEqual(["/book?start=2026-10-27"]);
    expect(slidesFrom(played)).toEqual(["24px"]);
    expect(document.activeElement).toBe(weekButton("Après"));

    await press("Avant");
    expect(times()).toEqual(["/book?start=2026-10-20"]);
    expect(slidesFrom(played)).toEqual(["24px", "-24px"]);
  });

  it("the times move, the week's buttons stay in place", async () => {
    await open();
    await press("Après");
    const slid = played.filter(({ frames }) => frames[0]?.translate !== undefined).map(({ target }) => target);
    expect(slid).toHaveLength(1);
    expect(slid[0]!.querySelector('a[href="/book?start=2026-10-27"]')).not.toBeNull();
    expect(slid[0]!.contains(weekButton("Après"))).toBe(false);
  });

  it("the arrows move the focus from one time to the next, each a link", async () => {
    const free = day("2026-10-20");
    const later = { id: "2026-10-20T15:00:00.000Z", label: "11 h", href: "/book?start=later" };
    const slots = [...free.slots, later];
    await open(false, [{ ...free, slots, groups: [{ id: "morning", label: "Matin", slots }] }]);
    const [ten, eleven] = host.querySelectorAll<HTMLAnchorElement>("a");
    ten!.focus();
    const arrow = (key: string) =>
      act(async () => document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true })));
    await arrow("ArrowRight");
    expect(document.activeElement).toBe(eleven);
    await arrow("ArrowLeft");
    expect(document.activeElement).toBe(ten);
  });

  it("are there at once under reduced motion", async () => {
    await open(true);
    await press("Après");
    expect(times()).toEqual(["/book?start=2026-10-27"]);
    expect(played).toEqual([]);
  });
});
