import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";

// The « Founder name guard » job of ci.yml says where it requires its secret (krizaka-internal#8317). GitHub gives a repository's secrets
// neither to a fork's pull request nor to Dependabot's: requiring one there is red whatever the change holds. The merge group has it
// and reads the same files.
const ci = readFileSync(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8");
const condition = /FOUNDER_NAME_GUARD_REQUIRED: \$\{\{ (.+) \}\}/.exec(ci)[1];

/** The workflow's own expression, computed for one event: `&&`, `||`, `!`, `==` and quoted strings read the same in JavaScript. */
const required = (github) => runInNewContext(`Boolean(${condition})`, { github });
const pullRequest = ({ author, fork = false }) => ({
  event_name: "pull_request",
  event: { pull_request: { user: { login: author }, head: { repo: { fork } } } },
});

describe("where the founder name guard requires its secret", () => {
  it("the guard is required everywhere the secret can be read, the merge group included", () => {
    expect(required(pullRequest({ author: "dependabot[bot]" }))).toBe(false);
    expect(required(pullRequest({ author: "someone", fork: true }))).toBe(false);
    expect(required({ event_name: "merge_group", event: {} })).toBe(true);
    expect(required({ event_name: "push", event: {} })).toBe(true);
  });

  it("an ordinary pull request without the secret is red", () => {
    expect(required(pullRequest({ author: "krizaka-agents[bot]" }))).toBe(true);
    expect(required(pullRequest({ author: "someone" }))).toBe(true);
  });
});
