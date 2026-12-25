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

`node scripts/conformance.mjs --repos folioviv` of krizaka/.github judges main against the org's rules. What each of these cells reads here:

| Cell                  | Where it is met in this repository                                                                                                                   |
| :-------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------- |
| `dependabot-config`   | `.github/dependabot.yml`: every entry carries `area:deps`, `type:chore`, `repo:folioviv`, `lane:folioviv` (`scripts/dependabot-ecosystems.test.mjs`) |
| `product-readme`      | the generated blocks of `README.md`, `docs/architecture/c1.mmd`, `.github/workflows/readme.yml` on `pull_request` and `merge_group`                  |
| `public-no-amount`    | `apps/web/lib/public-no-amount.test.ts` reads the home and every public branch of the catalogues                                                     |
| `product-status-word` | `apps/web/lib/product-status.test.ts`: the home's word is the one of the status in `@krizaka/org`                                                    |
| `no-public-email`     | the privacy officer's address is a value (`apps/web/lib/privacy-officer.ts`, `{privacyEmail}`), never written in a catalogue                         |

These cells are not met by a file of this repository:

| Cell                              | What is missing                                                                                                                                                                                          | Ticket                                       |
| :-------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------- |
| `commit-trailers-required`        | a repository setting: `Security scan / commit trailers` is a required check of main                                                                                                                      | krizaka-internal#6108                        |
| `journeys`                        | the call of `post-deploy-journeys.yml`. Today's critical journeys need a test mailbox, a second server and the database, and they create users: on the deployed site they fail and leave accounts behind | krizaka-internal#8035, krizaka-internal#2736 |
| `release-propagation`             | `@krizaka` packages behind their release (`@krizaka/org`, `auth`, `storage` and others); an update that may break gets one ticket per product                                                            | krizaka-internal#8172                        |
| `required-checks-report-in-queue` | a repository setting: main requires `ci / SonarCloud` instead of the app's `SonarCloud Code Analysis`                                                                                                    | none open                                    |
| `org-labels`                      | a repository setting: the Label sync of krizaka/.github has not created the labels here yet                                                                                                              | none open                                    |
