import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ db: () => ({}) }));
vi.mock("@/lib/access", async () => {
  const { refuse } = await import("@/lib/http");
  return {
    requireSession: async () => {
      throw refuse(401, "UNAUTHENTICATED", "Sign in first");
    },
    requireOwnClient: async () => {
      throw new Error("must not be reached");
    },
  };
});
vi.mock("@/lib/media-storage", () => ({ privateMediaStorage: async () => ({}) }));

import { POST } from "./route";

describe("a request file upload", () => {
  it("answers 401 before the multipart body is read", async () => {
    const req = new Request("http://localhost/api/me/requests/x/files", {
      method: "POST",
      headers: { "content-type": "multipart/form-data; boundary=x" },
      body: "--x\r\n",
    });
    const formData = vi.spyOn(req, "formData");
    const res = await POST(req, { params: Promise.resolve({ id: "6f1c2d3e-4b5a-4c7d-8e9f-0a1b2c3d4e5f" }) });
    expect(res.status).toBe(401);
    expect(formData).not.toHaveBeenCalled();
  });
});
