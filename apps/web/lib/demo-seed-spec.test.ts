import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const DEPLOY = join(__dirname, "../../../deploy/digitalocean");
const specs = readdirSync(DEPLOY).filter((file) => file.endsWith(".yaml"));
const read = (file: string) => readFileSync(join(DEPLOY, file), "utf8");

/** The lines of the component `name`, up to the next component or section. */
function component(spec: string, name: string): string[] {
  const lines = spec.split("\n");
  const start = lines.indexOf(`  - name: ${name}`);
  if (start < 0) {
    return [];
  }
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => /^( {2}- |\S)/.test(line));
  return rest.slice(0, end < 0 ? undefined : end).map((line) => line.trim());
}

describe("the demo seed job of the dev deployment (krizaka-internal#8204)", () => {
  it("runs after a successful deploy, as a dev deployment, with the database's address and certificate as secrets", () => {
    const job = component(read("app.yaml"), "seed-demos");
    expect(job).toContain("kind: POST_DEPLOY");
    expect(job).toContain("run_command: node seed-demos.mjs");
    const keys = job.filter((line) => line.startsWith("- key: ")).map((line) => line.slice("- key: ".length));
    expect(keys).toEqual(["APP_ENVIRONMENT", "DATABASE_URL", "DATABASE_CA_CERT"]);
    expect(job[job.indexOf("- key: APP_ENVIRONMENT") + 2]).toBe('value: "dev"');
  });

  it("is in the dev spec only: demo data never reaches production", () => {
    expect(specs.filter((file) => read(file).includes("seed-demos"))).toEqual(["app.yaml"]);
    expect(read("app.yaml")).toMatch(/^name: folioviv-dev$/m);
  });
});
