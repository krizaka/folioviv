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

**www.folioviv.com.** The public export of the app (`pnpm build:public`: the home, the guide and the privacy page, in both languages, with no
sign-up and no sign-in) is served by the DigitalOcean app `folioviv-coming-soon` (team krizaka-prod), described by
`deploy/digitalocean/www.app.yaml`. `/` is the French home itself; an address the export does not hold answers its 404 page.
Beside its pages it serves `robots.txt`, `sitemap.xml` (its own pages only) and `llms.txt`, written from `apps/web/lib/public-build/app`, and the app's social card `og.png`.

- **A change of the spec** applies nothing by itself: `folioviv-www-apply.yml` opens an issue labelled `prod-approval`, and only the founder's
  comment `approve` on it starts the job that applies the spec, checks that the live deployment is built from main, then runs
  `node scripts/check-www-live.mjs` (`/`, `/fr` and `/en` answer 200 with the home, the four files are the export's, sign-in and sign-up answer 404, the apex goes to www). That
  job needs the environment `prod` (branch `main` only) with the krizaka-prod `DIGITALOCEAN_ACCESS_TOKEN`.
- **Any other merge to main** publishes by itself (`deploy_on_push`). The build runs `check:public` first: an export that holds a sign-in, a
  sign-up, a price or an app route fails there, and the live site stays as it was.
- **Rollback**: the app's previous deployment (DigitalOcean, the app's Activity tab, « Rollback »).

**Demo shops on dev.** The job `seed-demos` of `deploy/digitalocean/app.yaml` (`POST_DEPLOY`) runs `packages/db/src/demo-seed-job.ts` after each
successful deploy of folioviv-dev. It refuses any `APP_ENVIRONMENT` but `dev`, applies no migration, writes only the shops of `ALL_DEMO_SHOPS` held
by their own `.test` owner, and a second run changes no row. Its log holds counts: the demo shops public before and after, the demo addresses held by
another owner, and the other published shops the publication gate closes.
It also refreshes the photos and the page of the dog walker's shop when the database holds it (`refreshWalkerShop`: known by its address and `shops.showcase`, since
her owner's address is a secret the job does not have) and prints `the dog walker's photos: replaced` or `already there`, then `the dog walker's page: published` or `already there`.
It replaces them only when the shop holds none, or holds a capture of our app or another product's picture; a photo the owner added is never deleted.
When a run takes a borrowed video out, corrects the title of a demo clip or fills an empty wall, one more line counts them (`the demo shops' pages: …`).

- **A failure** is a line `seed-demos: ERROR …` in the job's log (App Platform › folioviv-dev › the deployment › `seed-demos`), and the demo shops
  answer 404. The job still ends with 0, so no alert is sent: DigitalOcean's documentation does not say what a failing `POST_DEPLOY` job does to the
  deployment ([jobs](https://docs.digitalocean.com/products/app-platform/how-to/manage-jobs/), read on 2026-12-25), and a demo seed must not take the site down.
- **Its image**: App Platform builds the whole Dockerfile again for each component, with the build variables of that component only. A job
  declares none, so the Dockerfile gives a default to what the build refuses empty (`APP_SEARCH_INDEXING=off`), and CI builds the image with
  no argument (`apps/web/lib/image-build-env.test.ts`).
- **Its cost**: a job is billed per second while it runs, with a one-minute minimum per
  [the pricing page](https://docs.digitalocean.com/products/app-platform/details/pricing/), at the rate of its size (`basic-xxs`: $5.00 a month).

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
| `required-checks-report-in-queue` | a repository setting: main requires `ci / SonarCloud` instead of the app's `SonarCloud Code Analysis`                                                                                                    | krizaka-internal#8205                        |
| `org-labels`                      | a repository setting: the Label sync of krizaka/.github has not created the labels here yet                                                                                                              | krizaka-internal#8205                        |
