import { readFileSync } from "node:fs";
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

describe("pnpm-lock.yaml holds every copy at or above its first patched version", () => {
  it.each([
    // [package, major line the advisory covers, first patched version]
    ["ws", 7, "7.5.14"], // GHSA-37g9-w4hg-h9qr
    ["cross-spawn", 7, "7.1.1"], // GHSA-ghv9-86vm-4v8m, GHSA-m6qr-m48x-3xhh, GHSA-w3gc-668g-rf8f
    ["plist", 3, "5.0.1"], // GHSA-rwwr-mcmf-whxp: every copy below 5 is vulnerable
  ])("%s %s.x >= %s", (name, major, patched) => {
    const versions = resolved(name);
    expect(versions.length).toBeGreaterThan(0);
    for (const v of versions) {
      const vulnerableLine = Number(v.split(".")[0]) <= major;
      if (vulnerableLine) expect(cmp(v, patched)).toBeGreaterThanOrEqual(0);
    }
  });
});
