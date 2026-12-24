import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

// Open high and critical Dependabot advisories (krizaka-internal#7484): the lockfile must not resolve a copy below its first patched version.
const lock = readFileSync(new URL("../pnpm-lock.yaml", import.meta.url), "utf8");
const resolved = (name) =>
  [...lock.matchAll(new RegExp(`^  '?${name.replace("/", "\\/")}@(\\d+\\.\\d+\\.\\d+)(?=[':(])`, "gm"))].map(
    (m) => m[1],
  );
const cmp = (a, b) => {
  const [x, y] = [a, b].map((v) => v.split(".").map(Number));
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
};

const holdsFloor = (name, major, patched) => {
  const versions = resolved(name);
  expect(versions.length).toBeGreaterThan(0);
  for (const v of versions) {
    const vulnerableLine = Number(v.split(".")[0]) <= major;
    if (vulnerableLine) expect(cmp(v, patched)).toBeGreaterThanOrEqual(0);
  }
};

describe("pnpm-lock.yaml holds every copy at or above its first patched version", () => {
  it("ws 7.x >= 7.5.14", () => holdsFloor("ws", 7, "7.5.14")); // GHSA-37g9-w4hg-h9qr
  it("cross-spawn >= 7.1.1", () => holdsFloor("cross-spawn", 7, "7.1.1")); // GHSA-ghv9-86vm-4v8m, GHSA-m6qr-m48x-3xhh, GHSA-w3gc-668g-rf8f
  it("plist < 5 is gone, >= 5.0.1", () => holdsFloor("plist", 4, "5.0.1")); // GHSA-rwwr-mcmf-whxp
});

// Open Dependabot alerts of folioviv (krizaka-internal#7060): each copy is judged against its own vulnerable range, so glob 7 and minimatch 3 and 5 stay outside.
const VULNERABLE = {
  domutils: { from: "0.0.0", through: "4.0.2", patched: "4.1.0" }, // GHSA-67qx-9g9r-35qr, GHSA-42h4-gpjh-8xhf and 4 more
  "css-what": { from: "0.0.0", through: "8.0.9", patched: "8.1.0" }, // GHSA-2xp8-p559-r942, GHSA-4x64-245j-54h4, GHSA-9j36-46c5-8qff
  glob: { from: "13.0.5", through: "14.0.5", patched: "14.0.6" }, // GHSA-c6wh-w8c3-cv3g, GHSA-qxr8-q827-836c
  minimatch: { from: "11.0.6", through: "11.0.9", patched: "11.0.10" }, // GHSA-3924-r96c-gp9w
  "node-forge": { from: "0.0.0", through: "1.4.3", patched: "1.4.4" }, // GHSA-w73w-hhm4-q25p
  terser: { from: "0.0.0", through: "5.51.2", patched: "5.51.3" }, // GHSA-6jpm-p5cq-9q44
};
const inside = (v, { from, through }) => cmp(v, from) >= 0 && cmp(v, through) <= 0;

describe("the packages of the open Dependabot alerts", () => {
  it("no package of an open Dependabot alert resolves inside its vulnerable range", () => {
    for (const [name, range] of Object.entries(VULNERABLE)) {
      const versions = resolved(name);
      expect(versions.length, name).toBeGreaterThan(0);
      expect(
        versions.filter((v) => inside(v, range)),
        name,
      ).toEqual([]);
    }
  });

  it("no override pins a version inside a vulnerable range", () => {
    const workspace = readFileSync(new URL("../pnpm-workspace.yaml", import.meta.url), "utf8");
    const pins = [...workspace.matchAll(/^ {2}"([^"]+)": "(\d+\.\d+\.\d+)"/gm)].map((m) => ({
      name: m[1].replace(/@.*$/, ""),
      version: m[2],
    }));
    const scoped = pins.filter(({ name }) => name in VULNERABLE);
    expect(scoped.length).toBeGreaterThan(0);
    for (const { name, version } of scoped) expect(inside(version, VULNERABLE[name]), `${name}@${version}`).toBe(false);
  });

  it("css-select loads its patched css-what and domutils through its own require", () => {
    const fromMobile = createRequire(new URL("../apps/mobile/package.json", import.meta.url));
    const fromSvg = createRequire(fromMobile.resolve("react-native-svg/package.json"));
    const fromSelect = createRequire(fromSvg.resolve("css-select"));
    const versionOf = (name) => {
      const entry = fromSelect.resolve(name);
      const marker = `node_modules/${name}/`;
      const root = entry.slice(0, entry.lastIndexOf(marker) + marker.length);
      return JSON.parse(readFileSync(`${root}package.json`, "utf8")).version;
    };
    expect(cmp(versionOf("css-what"), "8.1.0")).toBeGreaterThanOrEqual(0);
    expect(cmp(versionOf("domutils"), "4.1.0")).toBeGreaterThanOrEqual(0);
    const { selectAll } = fromSvg("css-select");
    const { Document, Element } = fromSelect("domhandler");
    const path = new Element("path", { id: "p" });
    const dom = new Document([new Element("g", { class: "a" }, [path]), new Element("g", { class: "b" })]);
    expect(selectAll("g.a", dom)).toHaveLength(1);
    expect(selectAll("path#p", dom)).toEqual([path]);
  });
});
