# CI and deploy — Folioviv

**CI.** `.github/workflows/ci.yml` calls the organisation's reusable [`node-ci.yml`](https://github.com/krizaka/.github/blob/main/.github/workflows/node-ci.yml)
(pnpm and Playwright caches, `.next/cache`, PostgreSQL 16, timeouts, the `changes` gate). A change that touches only `docs/`, policy text or
templates skips the heavy job; the required check « Lint · Typecheck · Tests · Build » still reports green. After the production build,
`scripts/ci-after-build.sh` runs the SEO family contract, checks that sign-up is closed and the responsive guard.

**Deploy.** `.krizaka-deploy.json` describes `folioviv-dev` (checked on dev.folioviv.com: noindex, robots Disallow, the API; the public address is www.folioviv.com). From a checkout of
[krizaka/.github](https://github.com/krizaka/.github) (`cd deploy && npm ci`):

```bash
node <krizaka/.github>/deploy/bin/krizaka-deploy.mjs deploy --dry-run --apply   # reads everything, changes nothing
node <krizaka/.github>/deploy/bin/krizaka-deploy.mjs deploy --apply --expect-sha "$(git rev-parse origin/main)"
```

It refuses any doctl context but `default`, asserts `APP_SEARCH_INDEXING=off`, never blanks a secret (live values are kept, `secret.sh @folioviv`
fills the rest), force-rebuilds, waits for ACTIVE, then checks the health URL, robots/noindex and `check-seo-family.mjs`, and prints the
previous deployment (the rollback target). See [docs/standards/ci-and-deploy.md](https://github.com/krizaka/.github/blob/main/docs/standards/ci-and-deploy.md).

## Conformance row (krizaka-internal#5918)

`node scripts/conformance.mjs --repos folioviv` of krizaka/.github judges main against the frozen rule set. What each cell reads here:

| Cell                              | Where it is met in this repository                                                                                                                                       | Owner when not here   |
| :-------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------- |
| `dependabot-config`               | `.github/dependabot.yml`: every entry carries `area:deps`, `type:chore`, `repo:folioviv`, `lane:folioviv` (`scripts/dependabot-ecosystems.test.mjs`)                     |                       |
| `journeys`                        | `.github/workflows/journeys.yml` (`journeys / gate`) and `.github/workflows/post-deploy-journeys.yml` after `Deploy verify`, dev only: nothing is deployed to production |                       |
| `product-readme`                  | `README.md` generated blocks, `docs/architecture/c1.mmd`, `.github/workflows/readme.yml` on `pull_request` and `merge_group`                                             |                       |
| `public-no-amount`                | `apps/web/lib/public-no-amount.test.ts`                                                                                                                                  |                       |
| `product-status-word`             | `apps/web/lib/product-status.test.ts` (« En pause » / « Paused », read from `homeStatus()`)                                                                              |                       |
| `no-public-email`                 | the privacy officer's address is a value (`apps/web/lib/privacy-officer.ts`, `{privacyEmail}`), never a literal in a catalogue                                           |                       |
| `release-propagation`             | `bump-krizaka.yml` and `@krizaka/org` at the published version; Dependabot and the bump workflow keep it there                                                           |                       |
| `commit-trailers-required`        | a repository ruleset setting, not a file                                                                                                                                 | krizaka-internal#5903 |
| `required-checks-report-in-queue` | a repository ruleset setting: require `ci / SonarCloud` instead of the app's context                                                                                     | krizaka-internal#5049 |
| `org-labels`                      | the org Label sync workflow of krizaka/.github creates the labels                                                                                                        | krizaka-internal#7078 |
