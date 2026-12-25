import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import type { FetchLike } from "@krizaka/storage/node";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

// A script run with tsx (scripts/publish-home-media.mjs), tested here like the other scripts.
import { publishHomeMedia } from "../scripts/publish-home-media.mjs";

const MAGIC = { webm: [26, 69, 223, 163], mp4: [0, 0, 0, 24, 102, 116, 121, 112], jpg: [255, 216, 255] };
const SLOTS = ["fr-light", "fr-dark", "en-light", "en-dark"];
const FILES = [
  ...["phone-booking", "web-shop", "mac-hours"].flatMap((name) =>
    SLOTS.flatMap((slot) => [
      `loops/${name}-${slot}.webm`,
      `loops/${name}-${slot}.mp4`,
      `loops/${name}-${slot}-poster.jpg`,
    ]),
  ),
  ...["coiffure", "entrainement", "promenade"].flatMap((trade) =>
    SLOTS.map((slot) => `stills/metier-${trade}-${slot}.jpg`),
  ),
];
const bytesOf = (file: string) =>
  new Uint8Array([...MAGIC[file.split(".").pop() as keyof typeof MAGIC], ...Buffer.from(file)]);
const keyOf = (file: string) => {
  const [name, ext] = (file.split("/").pop() as string).split(".");
  const hash = createHash("sha256").update(bytesOf(file)).digest("hex").slice(0, 10);
  return `sites/folioviv/home/${name}.${hash}.${ext}`;
};

const ENV = {
  MEDIA_STORAGE_API_KEY: "test-password",
  MEDIA_STORAGE_ZONE: "test-zone",
  MEDIA_CDN_HOSTNAME: "krizaka-assets.b-cdn.net",
};

let folder: string;
let target: string;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "home-media-"));
  target = join(folder, "home-media.json");
  for (const file of FILES) {
    mkdirSync(dirname(join(folder, file)), { recursive: true });
    writeFileSync(join(folder, file), bytesOf(file));
  }
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));

/** The CDN and the storage API, in memory: a HEAD answers for the keys it holds, a PUT adds one. */
function cdn(held: string[] = []) {
  const keys = new Set(held);
  const calls: { method: string; url: string }[] = [];
  const fetchImpl: FetchLike = async (url, init) => {
    calls.push({ method: init.method, url });
    if (init.method === "PUT") keys.add(url.slice("https://storage.bunnycdn.com/test-zone/".length));
    const found = keys.has(new URL(url).pathname.slice(1));
    const status = init.method === "HEAD" && !found ? 404 : 200;
    const headers = { get: () => null };
    return { ok: status === 200, status, headers, text: async () => "", arrayBuffer: async () => new ArrayBuffer(0) };
  };
  const puts = () => calls.filter((call) => call.method === "PUT").map((call) => call.url);
  return { calls, puts, fetchImpl };
}

type Options = Pick<Parameters<typeof publishHomeMedia>[0], "write" | "fetchImpl"> & { env?: Record<string, string> };
const run = (options: Options) => {
  const out: string[] = [];
  const log: string[] = [];
  const done = publishHomeMedia({
    folder,
    target,
    env: {},
    out: (line: string) => out.push(line),
    log: (line: string) => log.push(line),
    ...options,
  });
  return { done, out, log };
};

describe("the script that publishes the home's media", () => {
  it("a dry run prints the media file and sends nothing", async () => {
    const held = keyOf(FILES[0] as string);
    const server = cdn([held]);
    const { done, out, log } = run({ write: false, fetchImpl: server.fetchImpl });
    await done;
    const printed = JSON.parse(out.join("\n"));
    expect(printed.loops.phone.fr.light.webm).toBe(held);
    expect(printed.trades.promenade.en.dark).toBe(keyOf("stills/metier-promenade-en-dark.jpg"));
    expect(server.calls.every((call) => call.method === "HEAD")).toBe(true);
    expect(server.calls).toHaveLength(48);
    expect(log.join("\n")).toContain(keyOf(FILES[1] as string));
    expect(log.join("\n")).not.toContain(held);
    expect(log[0]).toContain("47");
    expect(existsSync(target)).toBe(false);
  });

  it("a write uploads what is missing and records the names", async () => {
    const held = keyOf(FILES[0] as string);
    const server = cdn([held]);
    const { done } = run({ write: true, env: ENV, fetchImpl: server.fetchImpl });
    await done;
    const expected = FILES.slice(1).map((file) => `https://storage.bunnycdn.com/test-zone/${keyOf(file)}`);
    expect(server.puts().sort()).toEqual(expected.sort());
    const written = JSON.parse(readFileSync(target, "utf8"));
    expect(written.loops.phone.fr.light.webm).toBe(held);
    expect(written.loops.mac.en.dark.poster).toBe(keyOf("loops/mac-hours-en-dark-poster.jpg"));

    const again = cdn(FILES.map(keyOf));
    await run({ write: true, env: {}, fetchImpl: again.fetchImpl }).done;
    expect(again.puts()).toEqual([]);
  });

  it("a write without the storage of the Krizaka CDN sends nothing", async () => {
    for (const env of [{}, { ...ENV, MEDIA_CDN_HOSTNAME: "another.b-cdn.net" }]) {
      const server = cdn();
      await expect(run({ write: true, env, fetchImpl: server.fetchImpl }).done).rejects.toThrow(/MEDIA_/);
      expect(server.puts()).toEqual([]);
      expect(existsSync(target)).toBe(false);
    }
  });

  it("an incomplete folder stops before any upload", async () => {
    rmSync(join(folder, "stills/metier-promenade-en-dark.jpg"));
    const server = cdn();
    const { done } = run({ write: true, env: ENV, fetchImpl: server.fetchImpl });
    await expect(done).rejects.toThrow("stills/metier-promenade-en-dark.jpg");
    expect(server.calls).toEqual([]);
    expect(existsSync(target)).toBe(false);
  });
});
