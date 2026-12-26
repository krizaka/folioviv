#!/usr/bin/env node
/* eslint-disable no-console -- a command-line tool: its output is the interface */
// Builds the waiting page: every file of site/ must be the one site.sha256 names, then the folder is copied to out/.
// DigitalOcean runs it (deploy/digitalocean/www.app.yaml), so a file changed by accident stops the deploy before a visitor sees it.
import { createHash } from "node:crypto";
import { cpSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

export const sha256 = (content) => createHash("sha256").update(content).digest("hex");

/** The files of a folder, by their path in it, sorted. */
export const filesOf = (folder) =>
  readdirSync(folder, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(folder, join(entry.parentPath, entry.name)).split(sep).join("/"))
    .sort((a, b) => a.localeCompare(b, "en"));

/** The list of the page's files (`<sha256>  <path>`, the format of `shasum`): path -> hash. */
export const listedFiles = (page) =>
  new Map(
    readFileSync(join(page, "site.sha256"), "utf8")
      .trimEnd()
      .split("\n")
      .map((line) => [line.slice(66), line.slice(0, 64)]),
  );

/** What separates the folder from its list, one line per file. */
function differences(site, listed) {
  const present = filesOf(site);
  return [
    ...[...listed.keys()].filter((file) => !present.includes(file)).map((file) => `missing: ${file}`),
    ...present.filter((file) => !listed.has(file)).map((file) => `not listed: ${file}`),
    ...present
      .filter((file) => listed.has(file) && sha256(readFileSync(join(site, file))) !== listed.get(file))
      .map((file) => `changed: ${file}`),
  ];
}

/** Checks the page's folder, then writes it to `out`; returns the number of files. */
export function buildSite(page, out) {
  const site = join(page, "site");
  const listed = listedFiles(page);
  const found = differences(site, listed);
  if (found.length > 0) throw new Error(`The waiting page is not the one site.sha256 names:\n${found.join("\n")}`);
  rmSync(out, { recursive: true, force: true });
  cpSync(site, out, { recursive: true });
  return listed.size;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const page = dirname(fileURLToPath(import.meta.url));
  console.log(`waiting page: ${buildSite(page, join(page, "out"))} files checked and written to out/`);
}
