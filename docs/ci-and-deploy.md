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

**Demo shops on dev.** The job `seed-demos` of `deploy/digitalocean/app.yaml` (`POST_DEPLOY`) runs `packages/db/src/demo-seed-job.ts` after each
successful deploy of folioviv-dev. It refuses any `APP_ENVIRONMENT` but `dev`, applies no migration, writes only the shops of `ALL_DEMO_SHOPS` held
by their own `.test` owner, and a second run changes no row. Its log holds counts: the demo shops public before and after, the demo addresses held by
another owner, and the other published shops the publication gate closes.

- **A failure** is a line `seed-demos: ERROR …` in the job's log (App Platform › folioviv-dev › the deployment › `seed-demos`), and the demo shops
  answer 404. The job still ends with 0, so no alert is sent: DigitalOcean's documentation does not say what a failing `POST_DEPLOY` job does to the
  deployment ([jobs](https://docs.digitalocean.com/products/app-platform/how-to/manage-jobs/), read on 2026-12-25), and a demo seed must not take the site down.
- **Its cost**: a job is billed per second while it runs, with a one-minute minimum per
  [the pricing page](https://docs.digitalocean.com/products/app-platform/details/pricing/), at the rate of its size (`basic-xxs`: $5.00 a month).
