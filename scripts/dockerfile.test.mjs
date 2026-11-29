import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const dockerfile = readFileSync(new URL("../deploy/docker/Dockerfile", import.meta.url), "utf8");

// @ast-grep/cli's postinstall finds no linux-musl binary on node:alpine: the image installs without install scripts.
describe("the image build", () => {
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

  it("keeps no RUN instruction right after another one (one layer each) and no line over 140 characters", () => {
    const lines = dockerfile.split("\n");
    const instructions = lines.filter((line) => /^[A-Z]+\s/.test(line)).map((line) => line.split(/\s/)[0]);
    const doubled = instructions.filter((name, i) => name === "RUN" && instructions[i - 1] === "RUN");
    expect(doubled).toEqual([]);
    expect(lines.filter((line) => !line.startsWith("#") && line.length > 140)).toEqual([]);
  });
});
