// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { type Played, slidesFrom, stubMotion } from "@/lib/test-motion";

import { GuestBooking } from "./GuestBooking";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push() {}, refresh() {} }) }));
vi.mock("@/lib/i18n-client", () => {
  const spoken = { say: (key: string) => key, locale: "fr" };
  return { useSay: () => spoken, useVocabulary: () => ({ dependants: false }) };
});
vi.mock("@/components/app/ShopSession", () => ({ useOptionalShopRoutes: () => null }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const DATA = {
  shop: { name: "Pattes de Saint-Henri", slug: "pattes-saint-henri" },
  serviceId: "s-1",
  zoneId: null,
  staffId: null,
  startsAt: "2026-10-29T14:00:00.000Z",
  signInHref: "/fr/sign-in",
};
const DETAILS = { fullName: "Camille Roy", email: "camille@example.com", phone: "514-555-0142" };

let host: HTMLElement;
let root: Root;
let played: readonly Played[];
beforeEach(async () => {
  played = stubMotion();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () => root.render(<GuestBooking data={DATA} />));
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

const submit = () => host.querySelector<HTMLButtonElement>('button[type="submit"]')!;

/** Fills the details as a client does, then sends them; the server's answer waits for the test. */
async function sendDetails() {
  let answer: (response: Response) => void = () => undefined;
  const answered = new Promise<Response>((resolve) => {
    answer = resolve;
  });
  vi.stubGlobal("fetch", () => answered);
  for (const [name, value] of Object.entries(DETAILS)) {
    const field = host.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, value);
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
  }
  await act(async () => host.querySelector<HTMLElement>('[role="checkbox"], input[type="checkbox"]')!.click());
  await act(async () => submit().click());
  return async (response: Response) => act(async () => answer(response));
}
const CODE_SENT = () => Response.json({ challengeId: "c-1", ttlMinutes: 15 });

describe("a visitor books step by step (krizaka-internal#8353)", () => {
  it("the button shows it is working while the details are sent, with the same label", async () => {
    const label = submit().textContent;
    const answered = await sendDetails();
    await vi.waitFor(() => expect(submit().getAttribute("aria-busy")).toBe("true"));
    expect(submit().textContent).toBe(label);
    await answered(CODE_SENT());
  });

  it("a refusal is said, and the button says it failed, with the same label", async () => {
    const label = submit().textContent;
    const answered = await sendDetails();
    await answered(Response.json({ error: { code: "SLOT_TAKEN", message: "taken" } }, { status: 409 }));
    await vi.waitFor(() => expect(submit().dataset.kzStatus).toBe("error"));
    expect(submit().getAttribute("aria-busy")).toBeNull();
    expect(submit().textContent).toBe(label);
    expect(host.querySelector('[role="alert"]')?.textContent).toContain("errors.");
  });

  it("the code step takes the place of the details, and the focus is on its heading", async () => {
    const answered = await sendDetails();
    await answered(CODE_SENT());
    await vi.waitFor(() => expect(document.activeElement?.id).toBe("guest-code-title"));
    expect(document.activeElement?.tagName).toBe("H2");
    expect(host.querySelector("#guest-title")).toBeNull();
    expect(slidesFrom(played)).toEqual(["24px"]);
  });

  it("under reduced motion the code step is there at once: nothing moves, the focus still goes to its heading", async () => {
    played = stubMotion(true);
    const answered = await sendDetails();
    await answered(CODE_SENT());
    await vi.waitFor(() => expect(document.activeElement?.id).toBe("guest-code-title"));
    expect(played).toEqual([]);
  });
});
