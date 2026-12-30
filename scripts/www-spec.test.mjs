import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { PUBLIC_OUT_DIR } from "../apps/web/lib/public-build/routes.mjs";

// The spec of www.folioviv.com and the workflow that applies it (krizaka-internal#7396, #7954, #8504).
const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
const withoutComments = (text) =>
  text
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("#"))
    .join("\n");
const SPEC = "deploy/digitalocean/www.app.yaml";
const spec = withoutComments(read(SPEC));
const workflow = withoutComments(read(".github/workflows/folioviv-www-apply.yml"));

/** The text of one job of the workflow: from its key to the next key of the same indent. */
const job = (name) => {
  const lines = workflow.split("\n");
  const start = lines.indexOf(`  ${name}:`);
  const length = lines.slice(start + 1).findIndex((line) => /^ {2}\S/.test(line));
  return lines.slice(start, length === -1 ? undefined : start + 1 + length).join("\n");
};

describe("the spec of www.folioviv.com", () => {
  it("builds this repository's main, never another repository", () => {
    expect(spec.match(/repo: .*/g)).toEqual(["repo: krizaka/folioviv"]);
    expect(spec.match(/branch: .*/g)).toEqual(["branch: main"]);
  });

  it("updates the live app in place: a new name would create a second one", () => {
    expect(spec).toMatch(/^name: folioviv-coming-soon$/m);
    expect(spec).toMatch(/^region: tor$/m);
  });

  it("is one static site: no service, no job, no variable, no secret", () => {
    expect(spec.match(/^static_sites:$/gm)).toHaveLength(1);
    expect(spec).not.toMatch(/^(services|jobs|workers|databases|functions):/m);
    expect(spec).not.toMatch(/envs:|SECRET|EV\[|token|password/i);
  });

  it("answers on www, the apex sent to www with a 308", () => {
    expect(spec).toContain("- domain: www.folioviv.com\n    type: PRIMARY");
    expect(spec).toContain("- domain: folioviv.com\n    type: ALIAS");
    expect(spec).toContain(
      "exact: folioviv.com\n      redirect:\n        authority: www.folioviv.com\n        redirect_code: 308",
    );
  });

  it("builds the public export, checks it before anything is served, and serves the folder it wrote", () => {
    expect(spec).toContain("source_dir: /\n");
    expect(spec).toContain("build_command: pnpm build:public && pnpm --filter @folioviv/web check:public\n");
    expect(spec).toContain(`output_dir: apps/web/${PUBLIC_OUT_DIR}\n`);
    const { scripts } = JSON.parse(read("apps/web/package.json"));
    expect(scripts["build:public"]).toBe("node scripts/build-public.mjs");
    expect(scripts["check:public"]).toBe("node scripts/check-public-export.mjs");
    expect(JSON.parse(read("package.json")).scripts["build:public"]).toBe("pnpm --filter @folioviv/web build:public");
  });

  it("names the page of `/` and the one of an unknown address, never left to the host (krizaka-internal#6508)", () => {
    expect(spec).toContain("index_document: index.html\n");
    expect(spec).toContain("error_document: 404.html\n");
  });

  it("publishes each later merge of main by itself, and says how to go back", () => {
    expect(spec.match(/deploy_on_push: .*/g)).toEqual(["deploy_on_push: true"]);
    expect(read(SPEC)).toContain("ROLLBACK: the app's previous deployment");
  });
});

describe("the workflow that applies it", () => {
  it("starts on a merge of the spec, and on a comment", () => {
    expect(workflow).toContain(`push:\n    branches: [main]\n    paths:\n      - ${SPEC}\n  issue_comment:`);
    expect(workflow).not.toContain("workflow_dispatch");
  });

  it("opens an approval issue on a merge, and applies nothing", () => {
    const ask = job("request-approval");
    expect(ask).toContain("if: github.event_name == 'push'");
    expect(ask).toContain("gh issue create");
    expect(ask).toContain("--label prod-approval");
    expect(ask).not.toMatch(/doctl|environment:|secrets\./);
  });

  it("applies in one job only, started by the founder's « approve » on the workflow's own issue", () => {
    const apply = job("apply-www");
    for (const condition of [
      "github.event_name == 'issue_comment'",
      "!github.event.issue.pull_request",
      "github.event.issue.user.login == 'github-actions[bot]'",
      "contains(github.event.issue.labels.*.name, 'prod-approval')",
      "github.event.comment.user.id == 7701298 && github.event.comment.body == 'approve'",
    ]) {
      expect(apply).toContain(condition);
    }
    for (const only of ["doctl apps update", "environment: prod", "secrets.DIGITALOCEAN_ACCESS_TOKEN"]) {
      expect(workflow.split(only), only).toHaveLength(2);
      expect(apply).toContain(only);
    }
    expect(workflow).not.toMatch(/doctl apps (delete|create) /);
  });

  it("gives no event text to a shell, and no right by default", () => {
    expect(workflow).toMatch(/^permissions: \{\}$/m);
    expect(workflow).not.toMatch(/\$\{\{\s*github\.event\.(comment|issue\.(title|body))/);
  });

  it("holds the live deployment to this repository's main: the commit applied, or a later one", () => {
    const apply = job("apply-www");
    expect(apply).toContain('[ "$repo" != "$GITHUB_REPOSITORY" ] || [ "$branch" != main ]');
    expect(apply).toContain("compare/$(git rev-parse HEAD)...$built");
    expect(apply).toMatch(/identical \| ahead\)/);
  });

  it("then checks the live site: the root, both homes, and sign-in and sign-up closed", () => {
    const apply = job("apply-www");
    expect(apply.indexOf("node scripts/check-www-live.mjs")).toBeGreaterThan(apply.indexOf("doctl apps update"));
  });
});

describe("the page www.folioviv.com served before the public export", () => {
  it("has left the repository: its files, its build, its tests and its mentions", () => {
    const tracked = execFileSync("git", ["ls-files"], { cwd: new URL("..", import.meta.url), encoding: "utf8" });
    expect(tracked.split("\n").filter((file) => file.includes("waiting-page"))).toEqual([]);
    const readers = [SPEC, ".github/workflows/folioviv-www-apply.yml", ".prettierignore", "sonar-project.properties"];
    for (const file of [...readers, "docs/ci-and-deploy.md"]) {
      expect(read(file), file).not.toMatch(/waiting[- ]page/i);
    }
  });
});
