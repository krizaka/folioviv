import { beforeEach, describe, expect, it, vi } from "vitest";

import { INTERNAL_CALL_HEADER, internalCallToken } from "@/lib/internal-call";

const publicShop = vi.fn();
vi.mock("@folioviv/db", () => ({
  publicShop: (...args: unknown[]) => publicShop(...args),
  activeDomainOfSlug: async () => null,
  currentSlugOf: async () => null,
  shopOfCustomHost: async () => null,
}));
vi.mock("@/lib/db", () => ({ db: () => ({}) }));

import { GET } from "./route";

describe("the internal shop lookup", () => {
  beforeEach(() => publicShop.mockReset().mockResolvedValue({}));

  it("answers 401 without the service credential and enumerates nothing", async () => {
    const res = await GET(new Request("http://localhost/api/internal/shop-exists?slug=atelier"));
    expect(res.status).toBe(401);
    expect(publicShop).not.toHaveBeenCalled();
  });

  it("answers 401 for a wrong credential", async () => {
    const res = await GET(
      new Request("http://localhost/api/internal/shop-exists?slug=atelier", {
        headers: { [INTERNAL_CALL_HEADER]: "nope" },
      }),
    );
    expect(res.status).toBe(401);
  });

  it("answers the proxy that carries the credential", async () => {
    const res = await GET(
      new Request("http://localhost/api/internal/shop-exists?slug=atelier", {
        headers: { [INTERNAL_CALL_HEADER]: internalCallToken() },
      }),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ slug: "atelier", domain: null });
  });
});
