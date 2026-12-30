import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { readEnv } from "./env";

const root = join(__dirname, "../../..");
const dockerfile = readFileSync(join(root, "deploy/docker/Dockerfile"), "utf8");
const spec = readFileSync(join(root, "deploy/digitalocean/app.yaml"), "utf8");

/** What `next build` reads from the image: each argument of the Dockerfile, as passed, else its default, else an empty string. */
function buildEnvironment(passed: Record<string, string>): Record<string, string> {
  const args = [...dockerfile.matchAll(/^ARG (\w+)(?:=(\S+))?$/gm)];
  return Object.fromEntries(args.map(([, name = "", byDefault = ""]) => [name, passed[name] ?? byDefault]));
}

/** The components of the deploy spec, each with the variables App Platform passes to its image build. */
const components = spec
  .split(/^ {2}- name: /m)
  .slice(1)
  .map((block) => ({
    name: block.split("\n", 1)[0] ?? "",
    passed: Object.fromEntries(
      [...block.matchAll(/- key: (\w+)\n +scope: \w*BUILD_TIME\n +value: "?([^"\n]*)/g)].map(([, key, value]) => [
        key,
        value,
      ]),
    ) as Record<string, string>,
  }));

// App Platform builds the whole Dockerfile once per component, the site included, with that component's own build variables: a job that
// declared none broke the deployment of 2026-12-25 while the image of the site was built (krizaka-internal#8218).
describe("the image build of each component", () => {
  it("reads a valid environment, closed to search engines, whatever build variables the component declares", () => {
    expect(components.map((c) => c.name)).toEqual(["schema-drift", "seed-demos", "web"]);
    expect(components.find((c) => c.name === "web")?.passed).toHaveProperty("APP_SEARCH_INDEXING", "off");
    for (const { name, passed } of components) {
      expect(readEnv(buildEnvironment(passed)).APP_SEARCH_INDEXING, name).toBe("off");
    }
  });

  it("is checked by CI with no build argument, as a job is built", () => {
    expect(readFileSync(join(root, ".github/workflows/ci.yml"), "utf8")).not.toContain("container-build-args");
  });
});
