import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname } from "node:path";
import { describe, expect, it } from "vitest";

// Every lock file the repository tracks is watched by Dependabot (krizaka-internal#5918): the desktop's Cargo.lock had no cargo
// entry, so a yanked serde stayed pinned until cargo-deny turned the Language guards red on main.
const ROOT = new URL("../", import.meta.url);
const LOCKS = { "Cargo.lock": "cargo" };

/** The [ecosystem, directory] pairs of .github/dependabot.yml, read line by line (one `directory` follows each ecosystem). */
function watched() {
  const pairs = [];
  let ecosystem;
  for (const line of readFileSync(new URL(".github/dependabot.yml", ROOT), "utf8").split("\n")) {
    const [key, ...rest] = line.trim().replace(/^- /, "").split(":");
    const value = rest.join(":").trim().replaceAll('"', "");
    if (key === "package-ecosystem") ecosystem = value;
    if (key === "directory" && ecosystem) pairs.push(`${ecosystem} ${value}`);
  }
  return pairs;
}

const tracked = execFileSync("git", ["ls-files"], { cwd: ROOT, encoding: "utf8" }).split("\n");

describe("dependabot watches every tracked lock file", () => {
  const locks = tracked.filter((path) => Object.keys(LOCKS).some((name) => path === name || path.endsWith(`/${name}`)));

  it("finds the desktop's Cargo.lock", () => {
    expect(locks).toContain("apps/desktop/src-tauri/Cargo.lock");
  });

  it.each(locks)("%s has its Dependabot entry", (lock) => {
    const name = lock.split("/").at(-1);
    const directory = `/${dirname(lock)}`.replace(/^\/\.$/, "/");
    expect(watched()).toContain(`${LOCKS[name]} ${directory}`);
  });
});

// The org's `dependabot-config` rule (krizaka-internal#7078): every updates entry carries the four labels of the label sync.
describe("every Dependabot entry carries the org labels", () => {
  const text = readFileSync(new URL(".github/dependabot.yml", ROOT), "utf8");
  const entries = text.split(/^ {2}- package-ecosystem:/m).slice(1);
  const REQUIRED = ["area:deps", "type:chore", "repo:folioviv", "lane:folioviv"];

  it("finds the entries", () => {
    expect(entries.length).toBeGreaterThan(0);
  });

  it.each(entries.map((entry) => [entry.split("\n")[0].trim(), entry]))("%s has %j", (_name, entry) => {
    const labels = /labels: \[(.*)\]/.exec(entry)?.[1] ?? "";
    for (const label of REQUIRED) expect(labels).toContain(`"${label}"`);
  });
});
