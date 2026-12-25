#!/usr/bin/env node
// MANUAL TOOL (ADR-026), run by a person; owner: folioviv lane; listed in README.md « Manual tools »; the header below says how to run it.
// Publishes the home's recordings and stills to the Krizaka media CDN and writes their names to content/home-media.json.
// The folder holds `loops/<name>-<locale>-<theme>.{webm,mp4}` with `-poster.jpg`, and `stills/metier-<trade>-<locale>-<theme>.jpg`.
// Without --write it is a dry run: it prints the media file (stdout) and what the CDN lacks (stderr), and needs no key.
// With --write it uploads what is missing, then writes the file: MEDIA_STORAGE_API_KEY, MEDIA_STORAGE_ZONE and
// MEDIA_STORAGE_ENDPOINT (optional) of the zone behind krizaka-assets, and MEDIA_CDN_HOSTNAME, from the environment, never printed.
//
//   pnpm --filter @folioviv/web exec tsx scripts/publish-home-media.mjs <folder, absolute> [--write]
import { readFile, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";

import { createStorage, defineLayout, hashedName, remoteStore } from "@krizaka/storage/node";

import { systemClock } from "../app/system-clock.ts";
import { HOME_PREFIX, LOCALES, LOOP_NAMES, parseHomeMedia, THEMES, TRADES } from "../lib/home-media.ts";
import { MEDIA_CDN } from "../lib/tour.ts";
import { runMain } from "./run-main.mjs";

const TARGET = fileURLToPath(new URL("../content/home-media.json", import.meta.url));
const TYPES = { webm: "video/webm", mp4: "video/mp4", jpg: "image/jpeg" };
/** Well above the heaviest take (about 1 MiB): a raw recording put in the folder by mistake is refused. */
const MAX_BYTES = 5 * 1024 * 1024;

const record = (keys, of) => Object.fromEntries(keys.map((key) => [key, of(key)]));
const takes = (of) => record(LOCALES, (locale) => record(THEMES, (theme) => of(`${locale}-${theme}`)));

/** The media file, each file of the folder (`loops/…`, `stills/…`) named by `nameOf`. */
const mediaFile = (nameOf) => ({
  loops: record(Object.keys(LOOP_NAMES), (id) =>
    takes((slot) => {
      const base = `loops/${LOOP_NAMES[id]}-${slot}`;
      return { webm: nameOf(`${base}.webm`), mp4: nameOf(`${base}.mp4`), poster: nameOf(`${base}-poster.jpg`) };
    }),
  ),
  trades: record(TRADES, (trade) => takes((slot) => nameOf(`stills/metier-${trade}-${slot}.jpg`))),
});

/** Every file of the set, read before anything is sent: an incomplete folder is refused with the names it lacks. */
async function readSet(folder) {
  const files = [];
  mediaFile((file) => files.push(file));
  const read = await Promise.all(
    files.map(async (file) => {
      const bytes = await readFile(join(folder, file)).catch((error) => {
        if (error.code === "ENOENT") {
          return null;
        }
        throw error;
      });
      return { file, bytes };
    }),
  );
  const absent = read.filter(({ bytes }) => !bytes).map(({ file }) => file);
  if (absent.length > 0) {
    throw new Error(`the folder lacks: ${absent.join(", ")}`);
  }
  return new Map(
    read.map(({ file, bytes }) => [file, { bytes, key: HOME_PREFIX + hashedName(basename(file), bytes) }]),
  );
}

/** The files the CDN does not answer: a public HEAD, no key. */
async function notOnTheCdn(set, fetchImpl) {
  const answers = await Promise.all(
    [...set.values()].map(async (entry) => {
      const { ok } = await fetchImpl(`${MEDIA_CDN}/${entry.key}`, { method: "HEAD", headers: {} });
      return ok ? null : entry;
    }),
  );
  return answers.filter(Boolean);
}

/** The storage behind the CDN, from the environment; a zone served by another host is refused. */
function cdnStorage(env, fetchImpl) {
  const accessKey = env.MEDIA_STORAGE_API_KEY?.trim();
  const zone = env.MEDIA_STORAGE_ZONE?.trim();
  const { host } = new URL(MEDIA_CDN);
  if (!accessKey || !zone || env.MEDIA_CDN_HOSTNAME?.trim() !== host) {
    throw new Error(`--write needs MEDIA_STORAGE_API_KEY, MEDIA_STORAGE_ZONE and MEDIA_CDN_HOSTNAME=${host}`);
  }
  const endpoint = env.MEDIA_STORAGE_ENDPOINT?.trim() || "storage.bunnycdn.com";
  const store = remoteStore({ endpoint, zone, accessKey, fetch: fetchImpl, clock: systemClock });
  return createStorage({
    store,
    layout: defineLayout([HOME_PREFIX]),
    limits: { maxBytes: MAX_BYTES, signedUrlSeconds: 0 },
  });
}

async function upload(entries, storage) {
  for (const { bytes, key } of entries) {
    const file = basename(key);
    const [name, , ext] = file.split(".");
    // `upload` hashes the name itself: it gets the name the folder has.
    await storage.upload({ prefix: HOME_PREFIX, name: `${name}.${ext}`, bytes, allow: [TYPES[ext]] });
  }
}

/**
 * @param {object} options
 * @param {string} options.folder
 * @param {boolean} options.write
 * @param {Record<string, string | undefined>} options.env
 * @param {import("@krizaka/storage/node").FetchLike} options.fetchImpl
 * @param {(line: string) => void} options.out
 * @param {(line: string) => void} options.log
 * @param {string} [options.target]
 */
export async function publishHomeMedia({ folder, write, env, fetchImpl, out, log, target = TARGET }) {
  const set = await readSet(folder);
  const media = parseHomeMedia(mediaFile((file) => set.get(file).key));
  const text = JSON.stringify(media, null, 2);
  const missing = await notOnTheCdn(set, fetchImpl);
  log(`${missing.length} of ${set.size} files are not on the CDN${missing.length > 0 ? ":" : ""}`);
  for (const { key } of missing) log(`  ${key}`);
  if (!write) {
    out(text);
    return;
  }
  if (missing.length > 0) {
    await upload(missing, cdnStorage(env, fetchImpl));
  }
  await writeFile(target, `${text}\n`);
  log(`uploaded ${missing.length}, wrote content/home-media.json`);
}

async function main() {
  const args = process.argv.slice(2);
  const folder = args.find((arg) => !arg.startsWith("--"));
  if (!folder) {
    throw new Error("usage: publish-home-media.mjs <folder> [--write]");
  }
  await publishHomeMedia({
    folder,
    write: args.includes("--write"),
    env: process.env,
    fetchImpl: (url, init) => fetch(url, init),
    out: (line) => console.log(line),
    log: (line) => console.error(line),
  });
}

await runMain(import.meta.url, "publish-home-media", main);
