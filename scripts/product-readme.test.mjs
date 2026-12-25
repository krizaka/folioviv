import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

// The org's `product-readme` rule (krizaka-internal#4672, #5918): the README follows the template and its check reports in the merge queue.
describe("the product README", () => {
  const workflow = read(".github/workflows/readme.yml");
  const readme = read("README.md");

  it("calls the org's product-readme workflow, pinned by SHA, on pull_request and merge_group", () => {
    expect(workflow).toMatch(/uses: krizaka\/\.github\/\.github\/workflows\/product-readme\.yml@[0-9a-f]{40} # main/);
    for (const trigger of ["pull_request", "merge_group"]) expect(workflow).toContain(trigger);
    expect(workflow).toContain("repo: folioviv");
  });

  it("keeps the C1 schema and the three generated blocks", () => {
    expect(read("docs/architecture/c1.mmd")).toContain("flowchart");
    for (const block of ["head", "badges", "footer"]) {
      expect(readme).toContain(`<!-- product-readme:${block}:start`);
      expect(readme).toContain(`<!-- product-readme:${block}:end -->`);
    }
    for (const section of ["## Quick start", "## Details"]) expect(readme).toContain(section);
  });
});
