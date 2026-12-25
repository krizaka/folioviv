import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const dockerfile = readFileSync(new URL("../deploy/docker/Dockerfile", import.meta.url), "utf8");

// @ast-grep/cli's postinstall finds no linux-musl binary on node:alpine: the image installs without install scripts.
describe("the image build", () => {
  // krizaka-internal#5566: a cached `apk upgrade` layer kept busybox and OpenSSL at the versions of its build day (fixable HIGH).
  it("upgrades the apk packages of both stages with `--available`, so a cached layer cannot keep a fixed HIGH", () => {
    const upgrades = dockerfile.match(/^RUN apk upgrade .*$/gm) ?? [];
    expect(upgrades.length, "the base and the runner stages").toBe(2);
    for (const line of upgrades) expect(line).toMatch(/^RUN apk upgrade --no-cache --available\b/);
  });

  it("installs without running install scripts", () => {
    expect(dockerfile).toMatch(/(npm ci|pnpm install --frozen-lockfile)[^\n]*--ignore-scripts/);
  });

  it("copies only paths that exist in the repository (a deleted package once broke the deploy: #163)", () => {
    const sources = dockerfile
      .split("\n")
      .filter((line) => /^COPY\s/.test(line) && !/--from=/.test(line))
      .flatMap((line) =>
        line
          .replace(/^COPY\s+(--\S+\s+)*/, "")
          .trim()
          .split(/\s+/)
          .slice(0, -1),
      );
    expect(sources.length).toBeGreaterThan(0);
    const missing = sources.filter((src) => src !== "." && !existsSync(new URL(`../${src}`, import.meta.url)));
    expect(missing).toEqual([]);
  });

  it("ships each script a job of the deploy spec runs, bundled from a source that exists", () => {
    const spec = readFileSync(new URL("../deploy/digitalocean/app.yaml", import.meta.url), "utf8");
    const scripts = [...spec.matchAll(/^\s+run_command: node (\S+)\.mjs$/gm)].map((m) => m[1]);
    expect(scripts).toEqual(["schema-drift", "seed-demos"]);
    for (const name of scripts) {
      const source = dockerfile.match(new RegExp(` ${name}=(\\S+)`))?.[1];
      expect(existsSync(new URL(`../packages/db/${source}`, import.meta.url)), `${name}: ${source}`).toBe(true);
      expect(dockerfile).toMatch(new RegExp(`^COPY --from=builder .*/app/dist/${name}\\.mjs `, "m"));
    }
  });

  it("keeps no RUN instruction right after another one (one layer each) and no line over 140 characters", () => {
    const lines = dockerfile.split("\n");
    const instructions = lines.filter((line) => /^[A-Z]+\s/.test(line)).map((line) => line.split(/\s/)[0]);
    const doubled = instructions.filter((name, i) => name === "RUN" && instructions[i - 1] === "RUN");
    expect(doubled).toEqual([]);
    expect(lines.filter((line) => !line.startsWith("#") && line.length > 140)).toEqual([]);
  });
});
