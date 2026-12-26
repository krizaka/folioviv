#!/usr/bin/env node
/* eslint-disable no-console -- a command-line tool: its output is the interface */
// Is the site online the page of this folder? Every listed file is fetched and compared by its hash, then the two answers of the
// spec: a path the page does not hold is 404, and the apex goes to www. Read-only.
//   node deploy/waiting-page/check-live.mjs https://www.folioviv.com
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

import { listedFiles, sha256 } from "./build.mjs";

/** The address of a file: a page is served at its folder. */
const addressOf = (origin, file) =>
  `${origin}/${file
    .replace(/(^|\/)index\.html$/, "$1")
    .split("/")
    .map(encodeURIComponent)
    .join("/")}`;

async function checkFile([file, hash], origin, get) {
  const url = addressOf(origin, file);
  const answer = await get(url);
  const same = answer.status === 200 && sha256(Buffer.from(await answer.arrayBuffer())) === hash;
  return { ok: same, line: `${url} -> ${answer.status}, ${same ? "same bytes" : "NOT the file of the repository"}` };
}

/** One line per check, each with its verdict. `get` is `fetch`, given by the caller. */
export async function checkLive(listed, origin, get) {
  const files = await Promise.all([...listed].map((entry) => checkFile(entry, origin, get)));
  const absent = await get(`${origin}/fr/sign-in`);
  const apexUrl = `${origin.replace("//www.", "//")}/`;
  const apex = await get(apexUrl);
  const target = apex.headers.get("location");
  return [
    ...files,
    { ok: absent.status === 404, line: `${origin}/fr/sign-in -> ${absent.status}` },
    { ok: apex.status === 308 && target === `${origin}/`, line: `${apexUrl} -> ${apex.status} ${target}` },
  ];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [origin] = process.argv.slice(2);
  const listed = listedFiles(dirname(fileURLToPath(import.meta.url)));
  const checks = await checkLive(listed, origin, (url) => fetch(url, { redirect: "manual" }));
  for (const { ok, line } of checks) console.log(`${ok ? "ok " : "RED"} ${line}`);
  const red = checks.filter(({ ok }) => !ok).length;
  console.log(`${checks.length - red} of ${checks.length} checks pass`);
  process.exitCode = red === 0 ? 0 : 1;
}
