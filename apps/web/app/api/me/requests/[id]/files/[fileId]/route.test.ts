import { beforeEach, describe, expect, it, vi } from "vitest";

const CLIENT = "6f1c2d3e-4b5a-4c7d-8e9f-0a1b2c3d4e5f";
const REQUEST = "7a1d2c3b-aaaa-4bbb-8ccc-ddddeeeeffff";
const FILE = "8b2e3d4c-bbbb-4ccc-8ddd-eeeeffff0000";
const KEY = `user/folioviv/shops/s/requests/${REQUEST}/file.0123456789.pdf`;

const state = { member: true, ref: KEY, zone: true };

vi.mock("@/lib/db", () => ({ db: () => ({}) }));
vi.mock("@folioviv/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@folioviv/db")>()),
  clientRequestFileRef: async () => state.ref,
  removeClientRequestFile: async () => null,
}));
vi.mock("@/lib/client-requests", () => ({ removeStoredFiles: async () => undefined }));
vi.mock("@/lib/access", async () => {
  const { refuse } = await import("@/lib/http");
  return {
    requireOwnClient: async () => {
      if (!state.member) {
        throw refuse(404, "NOT_FOUND", "Not found");
      }
      return { client: { id: CLIENT } };
    },
  };
});
vi.mock("@/lib/media-storage", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/media-storage")>()),
  privateMediaStorage: async () =>
    state.zone ? { signedUrl: async (key: string) => `https://cdn.private.example/${key}?token=t&expires=1` } : null,
}));

import { GET } from "./route";

const open = () =>
  GET(new Request(`http://localhost/api/me/requests/${REQUEST}/files/${FILE}?clientId=${CLIENT}`), {
    params: Promise.resolve({ id: REQUEST, fileId: FILE }),
  });

describe("opening a request file", () => {
  beforeEach(() => Object.assign(state, { member: true, ref: KEY, zone: true }));

  it("redirects the owner to a short signed link, never cached", async () => {
    const res = await open();
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe(`https://cdn.private.example/${KEY}?token=t&expires=1`);
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("refuses a non-member with 404 and gives no link", async () => {
    state.member = false;
    const res = await open();
    expect(res.status).toBe(404);
    expect(res.headers.get("location")).toBeNull();
  });

  it("answers 404 for a file still on its old public address", async () => {
    state.ref = `https://cdn.example/${KEY}`;
    expect((await open()).status).toBe(404);
  });

  it("answers 503 while the private zone is off, never a public fallback", async () => {
    state.zone = false;
    expect((await open()).status).toBe(503);
  });
});
