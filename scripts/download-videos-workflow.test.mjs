import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "vitest";

// A bug means a missing guard: zizmor and Sonar (S7631) refused a workflow that ran with the org's secrets after a workflow_run.
const source = readFileSync(new URL("../.github/workflows/download-videos.yml", import.meta.url), "utf8");
const code = source.replace(/^\s*#.*$/gm, "");

describe("the download videos workflow", () => {
  it("runs on a schedule and on demand, never on a workflow_run", () => {
    assert.match(code, /schedule:/);
    assert.match(code, /workflow_dispatch:/);
    assert.doesNotMatch(code, /workflow_run/);
  });
  it("names the secrets it passes, never inherits them", () => {
    assert.doesNotMatch(code, /secrets:\s*inherit/);
    assert.match(code, /MEDIA_STORAGE_API_KEY: \$\{\{ secrets\.MEDIA_STORAGE_API_KEY \}\}/);
  });
  it("never writes the demo password to GITHUB_ENV", () => {
    assert.doesNotMatch(code, /GITHUB_ENV/);
  });
});

// Freshness: a recording is redone when a screen changes, in every language the product speaks.
const SCREEN_FOLDERS = [
  "apps/web/app/**",
  "apps/web/components/**",
  "apps/web/messages/**",
  "apps/web/scripts/showcase-web.mjs",
  "apps/mobile/app/**",
  "apps/mobile/src/**",
  "apps/mobile/.maestro-showcase/**",
];
const lines = code.split("\n");
const pathsBlock = () => {
  const start = lines.findIndex((l) => /^\s{4}paths:\s*$/.test(l));
  assert.notEqual(start, -1, "the push trigger has a paths filter");
  const found = [];
  for (const line of lines.slice(start + 1)) {
    const item = line.match(/^\s{6}- "?([^"\s]+)"?\s*$/);
    if (!item) break;
    found.push(item[1]);
  }
  return found;
};
const { LOCALES } = await import("./check-retired-names.mjs");
const PHONE_LOCALE = { fr: "fr-CA", en: "en" };

describe("the download videos workflow freshness", () => {
  it("the workflow runs on screen changes and weekly", () => {
    assert.match(code, /^ {2}push:\s*$/m);
    assert.match(code, /branches: \[main\]/);
    assert.match(code, /cron: "0 5 \* \* 1"/);
    assert.match(code, /^concurrency:\s*\n\s+group: .+\n\s+cancel-in-progress: true/m);
  });
  it("every screen folder is a trigger path", () => {
    const paths = pathsBlock();
    for (const folder of SCREEN_FOLDERS) assert.ok(paths.includes(folder), `${folder} is missing from paths`);
  });
  it("each language has its recording jobs", () => {
    for (const locale of LOCALES) {
      assert.match(code, new RegExp(`- ${locale}\\b`), `the web matrix lacks ${locale}`);
      assert.match(code, new RegExp(`locale: ${PHONE_LOCALE[locale]}\\b`), `the phone job lacks ${locale}`);
    }
    assert.match(code, /LOCALE: \$\{\{ matrix\.locale \}\}/);
    assert.match(code, /--locale "\$LOCALE"/);
    assert.equal((code.match(/^ {2}mobile-showcase-[a-z]+:/gm) ?? []).length, LOCALES.length);
  });
});
