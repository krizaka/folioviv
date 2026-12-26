#!/usr/bin/env node
// Is the site online the page of this folder? Every listed file is fetched and compared by its hash, then the two answers of the
// spec: a path the page does not hold is 404, and the apex goes to www. Read-only.
//   node deploy/waiting-page/check-live.mjs
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

import { listedFiles, sha256 } from "./build.mjs";

/** The one address of the page: never an argument, so the command reads no other site. */
const ORIGIN = "https://www.folioviv.com";

/** The address of a file: a page is served at its folder. */
const addressOf = (file) =>
  `${ORIGIN}/${file
    .replace(/(^|\/)index\.html$/, "$1")
    .split("/")
    .map(encodeURIComponent)
    .join("/")}`;

async function checkFile([file, hash], get) {
  const url = addressOf(file);
  const answer = await get(url);
  const same = answer.status === 200 && sha256(Buffer.from(await answer.arrayBuffer())) === hash;
  return { ok: same, line: `${url} -> ${answer.status}, ${same ? "same bytes" : "NOT the file of the repository"}` };
}

/** One line per check, each with its verdict. `get` is `fetch`, given by the caller. */
export async function checkLive(listed, get) {
  const files = await Promise.all([...listed].map((entry) => checkFile(entry, get)));
  const absent = await get(`${ORIGIN}/fr/sign-in`);
  const apexUrl = `${ORIGIN.replace("//www.", "//")}/`;
  const apex = await get(apexUrl);
  const target = apex.headers.get("location");
  return [
    ...files,
    { ok: absent.status === 404, line: `${ORIGIN}/fr/sign-in -> ${absent.status}` },
    { ok: apex.status === 308 && target === `${ORIGIN}/`, line: `${apexUrl} -> ${apex.status} ${target}` },
  ];
}

/** What the command prints, the count last, and its exit code: 1 when a check is red. */
export function reportOf(checks) {
  const passed = checks.filter(({ ok }) => ok).length;
  const lines = checks.map(({ ok, line }) => `${ok ? "ok " : "RED"} ${line}`);
  return {
    text: [...lines, `${passed} of ${checks.length} checks pass`].join("\n"),
    exitCode: passed === checks.length ? 0 : 1,
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const listed = listedFiles(dirname(fileURLToPath(import.meta.url)));
  const { text, exitCode } = reportOf(await checkLive(listed, (url) => fetch(url, { redirect: "manual" })));
  console.log(text);
  process.exitCode = exitCode;
}
