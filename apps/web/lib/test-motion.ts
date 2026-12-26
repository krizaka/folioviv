import { vi } from "vitest";

/** One motion the page asked the browser for. */
export interface Played {
  readonly target: Element;
  readonly frames: Keyframe[];
}

/**
 * The browser's motion in jsdom, which has none: every `element.animate(…)` is recorded, and the reader's choice about motion is the
 * test's. Take it back with `vi.unstubAllGlobals()`.
 */
export function stubMotion(reducedMotion = false): readonly Played[] {
  const played: Played[] = [];
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: reducedMotion && query.includes("prefers-reduced-motion"),
    addEventListener() {},
    removeEventListener() {},
  }));
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  Element.prototype.animate = function (this: Element, frames) {
    played.push({ target: this, frames: frames as Keyframe[] });
    return { cancel() {}, finish() {}, addEventListener() {} } as unknown as Animation;
  };
  Element.prototype.getAnimations = () => [];
  return played;
}

/** The slides sideways, by where they start: `24px` from the right, `-24px` from the left. */
export const slidesFrom = (played: readonly Played[]) =>
  played.flatMap(({ frames }) => (frames[0]?.translate === undefined ? [] : [frames[0].translate]));
