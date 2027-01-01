import type { ReactNode } from "react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { vi } from "vitest";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** For the tests in jsdom: what is watched is in view at once, or never, and the reader asks for less movement, or not. */
export function reducedMotion(reduce: boolean, { inView = true } = {}) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: reduce && query.includes("prefers-reduced-motion"),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      readonly seen: (entries: { isIntersecting: boolean; intersectionRatio: number; target: Element }[]) => void;
      constructor(seen: IntersectionObserverCallback) {
        this.seen = seen as unknown as typeof this.seen;
      }
      observe(target: Element) {
        if (inView) {
          this.seen([{ isIntersecting: true, intersectionRatio: 1, target }]);
        }
      }
      unobserve = vi.fn();
      disconnect = vi.fn();
    },
  );
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    },
  );
}

/** For the tests in jsdom: a node alive in the page, and how to take it away. */
export async function drawn(node: ReactNode) {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  await act(async () => root.render(node));
  return {
    host,
    close: async () => {
      await act(async () => root.unmount());
      host.remove();
    },
  };
}
