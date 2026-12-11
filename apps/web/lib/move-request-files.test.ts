import { describe, expect, it } from "vitest";

import { type MediaStorage, mediaStorage, privateMediaStorage } from "./media-storage";
import { moveRequestFilesToPrivate } from "./move-request-files";

const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, ...Array(32).fill(1)]);
const SHOP = "0b6c1f2e-1111-4222-8333-444455556666";
const REQUEST = "7a1d2c3b-aaaa-4bbb-8ccc-ddddeeeeffff";
const ADMIN = {
  provider: "local",
  maxMegabytes: 25,
  signedUrlSeconds: 300,
  endpoint: "",
  region: "",
  bucket: "",
  zone: "",
  prefix: "",
  pullHostname: "",
  publicBaseUrl: "",
} as const;
const PUBLIC_ENV = {
  MEDIA_STORAGE_API_KEY: "k",
  MEDIA_STORAGE_ZONE: "public-zone",
  MEDIA_STORAGE_ENDPOINT: "storage.example",
  MEDIA_CDN_HOSTNAME: "cdn.example",
};
const PRIVATE_ENV = {
  MEDIA_PRIVATE_STORAGE_API_KEY: "k",
  MEDIA_PRIVATE_STORAGE_ZONE: "private-zone",
  MEDIA_PRIVATE_STORAGE_ENDPOINT: "storage.example",
  MEDIA_PRIVATE_CDN_HOSTNAME: "cdn.private.example",
  MEDIA_PRIVATE_TOKEN_KEY: "t",
};

/** Two zones over one fake fetch: the public one holds the file; every call is recorded. */
async function zones() {
  const calls: string[] = [];
  const fetchImpl = async (url: string, init: { method: string }) => {
    calls.push(`${init.method} ${url}`);
    if (init.method === "GET" && url.includes("/public-zone/"))
      return new Response(jpeg, { status: 200, headers: { "content-type": "image/jpeg" } });
    return new Response(null, { status: init.method === "GET" ? 404 : 201 });
  };
  const publicZone = (await mediaStorage({ source: PUBLIC_ENV, admin: ADMIN, fetchImpl })) as MediaStorage;
  const privateZone = (await privateMediaStorage({ source: PRIVATE_ENV, admin: ADMIN, fetchImpl })) as MediaStorage;
  return { calls, publicZone, privateZone };
}

describe("moving the request files to the private zone (folioviv#353)", () => {
  it("copies to the private zone, records the key, then removes the public copy — in that order", async () => {
    const { calls, publicZone, privateZone } = await zones();
    const kept: [string, string][] = [];
    const url = `https://cdn.example/user/folioviv/shops/${SHOP}/requests/${REQUEST}/file.0123456789.jpg`;
    const result = await moveRequestFilesToPrivate({
      files: [{ id: "f1", shopId: SHOP, requestId: REQUEST, url }],
      publicZone,
      privateZone,
      keep: async (id, key) => {
        calls.push("KEEP");
        kept.push([id, key]);
      },
    });
    expect(result).toEqual({ moved: ["f1"], failed: [] });
    expect(kept[0]?.[1]).toMatch(
      new RegExp(`^user/folioviv/shops/${SHOP}/requests/${REQUEST}/file\\.[0-9a-f]{10}\\.jpg$`),
    );
    expect(kept[0]?.[1]).not.toContain("https://");
    const verbs = calls.map((c) => c.split(" ")[0]);
    expect(verbs).toEqual(["GET", "PUT", "KEEP", "DELETE"]);
    expect(calls[3]).toBe(`DELETE https://storage.example/public-zone/${url.slice("https://cdn.example/".length)}`);
  });

  it("a file that cannot be read is reported and its public copy is left alone", async () => {
    const { calls, publicZone, privateZone } = await zones();
    const result = await moveRequestFilesToPrivate({
      files: [{ id: "f2", shopId: SHOP, requestId: REQUEST, url: "https://elsewhere.example/x.jpg" }],
      publicZone,
      privateZone,
      keep: async () => {
        throw new Error("never reached");
      },
    });
    expect(result).toEqual({ moved: [], failed: ["f2"] });
    expect(calls).toEqual([]);
  });
});
