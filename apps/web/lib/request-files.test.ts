import { describe, expect, it } from "vitest";

import { deploymentPrivateMedia, type MediaStorage, mediaStorage, privateMediaStorage } from "./media-storage";
import {
  deleteStored,
  deleteStoredKey,
  detectRequestFile,
  MAX_REQUEST_FILE_BYTES,
  REQUEST_FILE_LINK_SECONDS,
  requestFileLink,
  storeRequestFile,
} from "./media-upload";

const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, ...Array(32).fill(1)]);
const pdf = new TextEncoder().encode("%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF");
const ENV = {
  MEDIA_STORAGE_API_KEY: "test-access-value",
  MEDIA_STORAGE_ZONE: "zone-x",
  MEDIA_STORAGE_ENDPOINT: "storage.example",
  MEDIA_CDN_HOSTNAME: "cdn.example",
  MEDIA_PRIVATE_STORAGE_API_KEY: "test-access-value",
  MEDIA_PRIVATE_STORAGE_ZONE: "zone-x",
  MEDIA_PRIVATE_STORAGE_ENDPOINT: "storage.example",
  MEDIA_PRIVATE_CDN_HOSTNAME: "cdn.private.example",
  MEDIA_PRIVATE_TOKEN_KEY: "test-token-value",
};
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
const SHOP = "0b6c1f2e-1111-4222-8333-444455556666";
const REQUEST = "7a1d2c3b-aaaa-4bbb-8ccc-ddddeeeeffff";

/** A storage over a fetch that records what it was asked and answers `status`. */
const open = async (status = 201) => {
  const calls: { url: string; method: string; headers: Record<string, string> }[] = [];
  const fetchImpl = async (url: string, init: { method: string; headers: Record<string, string> }) => {
    calls.push({ url, method: init.method, headers: init.headers });
    return new Response(null, { status });
  };
  const media = (await privateMediaStorage({
    source: ENV,
    admin: ADMIN,
    fetchImpl,
    maxBytes: MAX_REQUEST_FILE_BYTES,
  })) as MediaStorage;
  return { media, calls };
};

describe("a client's request files (folioviv#210)", () => {
  it("a photo or a PDF, by its bytes; anything else is refused", () => {
    expect(detectRequestFile(jpeg)).toMatchObject({ kind: "image", ext: "jpg" });
    expect(detectRequestFile(pdf)).toEqual({ ext: "pdf", mime: "application/pdf", kind: "pdf" });
    for (const text of ["<svg/>", "<html>", "PK\u0003\u0004 a zip", ""])
      expect(detectRequestFile(new TextEncoder().encode(text))).toBeNull();
    expect(MAX_REQUEST_FILE_BYTES).toBeLessThanOrEqual(5 * 1024 * 1024);
  });

  it("is stored content-hashed under the shop's requests/<id>/, and answered as a key, never a public CDN address", async () => {
    const { media, calls } = await open();
    const stored = await storeRequestFile(media, SHOP, REQUEST, pdf);
    expect(stored.kind).toBe("pdf");
    expect(stored.key).toMatch(
      new RegExp(`^user/folioviv/shops/${SHOP}/requests/${REQUEST}/file\\.[0-9a-f]{10}\\.pdf$`),
    );
    expect(JSON.stringify(stored)).not.toContain("https://");
    expect(calls[0]).toMatchObject({
      url: `https://storage.example/zone-x/${stored.key}`,
      method: "PUT",
    });
  });

  it("is read through a signed link of a few minutes, only for a key of the media root", async () => {
    const { media } = await open();
    const key = `user/folioviv/shops/${SHOP}/requests/${REQUEST}/file.0123456789.pdf`;
    const link = await requestFileLink(media, key);
    expect(link).toMatch(/^https:\/\/cdn\.private\.example\//);
    expect(new URL(link as string).searchParams.get("token")).toBeTruthy();
    const expires = Number(new URL(link as string).searchParams.get("expires"));
    expect(expires - Math.floor(Date.now() / 1000)).toBeLessThanOrEqual(REQUEST_FILE_LINK_SECONDS);
    expect(REQUEST_FILE_LINK_SECONDS).toBeLessThanOrEqual(300);
    // an old public address, another prefix or a traversal is never signed
    for (const ref of [`https://cdn.example/${key}`, "site/home/x.jpg", `${key}/../../x`])
      expect(await requestFileLink(media, ref)).toBeNull();
  });

  it("deleting reaches only the media root's own keys, and a file already gone counts as removed", async () => {
    const { media, calls } = await open(404);
    const key = `user/folioviv/shops/${SHOP}/requests/${REQUEST}/0123456789abcdef.jpg`;
    expect(await deleteStoredKey(media, key)).toBe(true);
    expect(calls).toEqual([
      { url: `https://storage.example/zone-x/${key}`, method: "DELETE", headers: { AccessKey: "test-access-value" } },
    ]);
    for (const ref of ["site/home/backdrop.jpg", "user/folioviv/../../site/x", "https://cdn.example/" + key])
      expect(await deleteStoredKey(media, ref)).toBe(false);
    expect(calls).toHaveLength(1);
  });

  it("the legacy public address of a file is still removable from the public zone until it is moved", async () => {
    const calls: string[] = [];
    const publicMedia = (await mediaStorage({
      source: ENV,
      admin: ADMIN,
      fetchImpl: async (url) => {
        calls.push(url);
        return new Response(null, { status: 200 });
      },
    })) as MediaStorage;
    const key = `user/folioviv/shops/${SHOP}/requests/${REQUEST}/0123456789abcdef.jpg`;
    expect(await deleteStored(publicMedia, `https://cdn.example/${key}`)).toBe(true);
    expect(calls).toEqual([`https://storage.example/zone-x/${key}`]);
  });

  it("the private zone is off — nothing is kept — until its key, zone, pull host and token key are all set", () => {
    expect(deploymentPrivateMedia({}).provider).toBe("none");
    expect(deploymentPrivateMedia({ ...ENV, MEDIA_PRIVATE_TOKEN_KEY: "" }).provider).toBe("none");
    expect(deploymentPrivateMedia(ENV).provider).toBe("http");
  });
});
