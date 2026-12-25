<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/folioviv-dark.svg">
    <img src=".github/assets/folioviv-light.svg" alt="Folioviv" width="96">
  </picture>
</p>

# Folioviv

> **Commercial name: Folioviv** (« Folioviv by Krizaka »). Folioviv is the code name: the repository, the packages, the addresses and the environment
> keep it; every word a person reads (pages, e-mails, receipts, the apps' names) says Folioviv, read from `@krizaka/org`. The displayed name is the
> administrator's setting `brand.displayName`; `pnpm run check:names` (`krizaka-code-names`, in CI after the build) fails on a code name in a built page,
> the catalogues or the mail templates.

**Run your shop, for less.** The all-in-one for independent Québec shops — hair and beauty salons, studios, consultants, freelancers:
bookings, client files with consent noted by purpose, bilingual invoices with GST 5 % and QST 9.975 %, a tax ledger, and the
GST/QST return **prepared** for the merchant to review and file.

[![CI](https://github.com/krizaka/folioviv/actions/workflows/ci.yml/badge.svg)](https://github.com/krizaka/folioviv/actions/workflows/ci.yml)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/krizaka/folioviv/badge)](https://scorecard.dev/viewer/?uri=github.com/krizaka/folioviv)
[![License: FSL-1.1-ALv2](https://img.shields.io/badge/license-FSL--1.1--ALv2-blue.svg)](LICENSE.md)
[![Quality Gate](https://sonarcloud.io/api/project_badges/measure?project=krizaka_folioviv&metric=alert_status)](https://sonarcloud.io/summary/new_code?id=krizaka_folioviv) [![Security Rating](https://sonarcloud.io/api/project_badges/measure?project=krizaka_folioviv&metric=security_rating)](https://sonarcloud.io/summary/new_code?id=krizaka_folioviv) [![Reliability Rating](https://sonarcloud.io/api/project_badges/measure?project=krizaka_folioviv&metric=reliability_rating)](https://sonarcloud.io/summary/new_code?id=krizaka_folioviv) [![Maintainability Rating](https://sonarcloud.io/api/project_badges/measure?project=krizaka_folioviv&metric=sqale_rating)](https://sonarcloud.io/summary/new_code?id=krizaka_folioviv) [![Coverage](https://sonarcloud.io/api/project_badges/measure?project=krizaka_folioviv&metric=coverage)](https://sonarcloud.io/summary/new_code?id=krizaka_folioviv)

Folioviv (商い _akinai_, trade) is a Krizaka product **in development**: nothing is deployed, sign-up is closed. The
know-how it shows: **running a shop, for less** — one tool instead of five, bookings to taxes prepared.

## What is built

- **Taxes to the cent** — money is integer cents; GST and QST are computed once on the taxable subtotal and rounded half
  away from zero (zero-rated lines stay at zero; a small supplier charges nothing). Tested on known invoices.
- **A ledger that balances** — every invoice posts its GST and QST to an append-only ledger; the database checks at
  commit that the lines make the subtotal and the ledger holds exactly the invoice's taxes. A correction is a credit note.
- **Send an invoice** — the shop queues bilingual invoice e-mails through the outbox. Every send gets a private, expiring
  link whose SHA-256 hash is stored; the page shows the invoice and payment balance, and opening is recorded without a pixel.
  Client erasure revokes the links. PDF download uses the browser's print stylesheet. The daily send limit per shop is an
  audited database setting (`limits.invoiceEmailsPerShopPerDay`, 50; 1–10000), changed in the admin configuration; the
  sender address is the deployment's (`MAIL_*`), a shop only chooses the display name.
- **"Prepare my tax return"** — the FPZ-500 figures (lines 101, 103/106/109, 203/206/209) from the ledger, with their
  working papers; **Folioviv
  prepares; the merchant files.** Nothing is transmitted to any government.
- **Bookings** — services, staff, schedules; the database refuses a double booking (`EXCLUDE` on time ranges).
- **Explorer** (`/explore`) — the published shops on a map (`@krizaka/ui/map`) and in a list, filtered by kind of service, open now and a free
  time today, searched by address or postal code or "near me" (asked on a click, never stored) and ranked by distance. The address search is a
  `GeocodingPort` whose service and attribution are the environment's (`APP_GEOCODER_*`); only what a shop's public page already shows travels.
- **The shop page in other languages** — the owner writes in French or English and offers the page in the languages they choose, inside the
  administrator's list (`storefront.languages.allowed`; `/fr`, `/en` and `/es` under `/s/<slug>`, a language that is off shows the source language).
  Each text is translated automatically through Sovkora (the `TranslationPort`, the Studio `text-translation`), stored with its status (`auto` or
  `edited`), its run and the version of its source, and edited by the owner on « Langues de votre page »; an edited text is never overwritten, a changed
  source flags the translation « à revoir ». Admin: `features.storefrontTranslation` (off until the Studio is wired) and `limits.translationsPerShopPerDay`.
- **Proposed images** — no section of a shop page is ever empty: each trade (salon, coaching, workshop, cleaning, pets, consulting) has neutral default
  photos, a cover with its silent loop and service images on the media CDN (`apps/folioviv/defaults/`, named by `apps/web/lib/default-media.manifest.json`).
  The owner picks them in « Images proposées » or turns them off; a slot they filled is never replaced; the administrator chooses which trades are offered.
- **Page templates** — two per trade, versioned data (order, variants, hue, paper, text styles), never a text or a photo: the owner picks one in « Apparence » with a
  preview, or at shop creation (the trade's default preselected); a page the owner reordered is asked « keep my order » before anything moves; a template that
  improves ships as a new version, « update available » in the picker, the page unchanged until the owner updates. The demo shops each wear one of their trade. Admin:
  `features.storefrontTemplates`, `storefront.templates.offered`, `storefront.templates.default.<trade>`.
- **Live storefront** — team states and free times refresh from the shop's slots channel while the page is visible.
  SSE carries only a slots-changed signal, never booking details; without it, the visit-time render remains.
  Audited database settings in the admin configuration control `realtime.storefront.enabled` (default `true`),
  `realtime.storefront.heartbeatSeconds` (15; 5–60) and `realtime.storefront.maxStreamsPerPage` (100; 1–1000 concurrent
  streams per shop page per server instance). Streams reconnect within five minutes to reread settings; no rebuild is needed.
- **Consent and erasure** — consent per purpose, append-only; erasure blanks personal data and keeps the invoices tax law requires.
- **Other calendars** — the owner's Google, Outlook, iCloud/CalDAV or ICS calendars are read, busy times only, to keep those slots free of bookings (ADR-004). Google asks for `calendar.freebusy`, Microsoft for `Calendars.ReadBasic` + `offline_access`; the grants are sealed at rest and revoked on disconnection. Each provider is a flag in the administration, off by default, and needs its OAuth client (`AUTH_CALENDAR_GOOGLE_CLIENT_ID`/`_SECRET`, `AUTH_CALENDAR_OUTLOOK_CLIENT_ID`/`_SECRET`).
- **Accounts** — sign-in, "forgot password" with one-use 30-minute links (the answer is the same for every address), a password change that ends the other sessions, a profile with Krizaka's default picture; registration is built and closed by configuration (`AUTH_SIGNUP_ENABLED`).
- **Not for restaurants, cafés, bars and bakeries with on-site consumption** — they must use a sales recording system certified MEV-WEB by Revenu Québec; the point of sale is a stub behind
  `APP_POS_ENABLED` until that scope and a payment provider are decided. No payment provider is wired.

## The shop page

Owners can reorder and show or hide the page's sections, and upload a logo. The per-shop `shop_page` record stores that
configuration; shops without a record keep the existing layout. Administrator feature switches always override owner
choices for upcoming wall, reels, reviews, follow and announcements sections. Photos are checked by their bytes and
stored by `@krizaka/storage` (`lib/media-storage.ts`: the administrator's provider in the `storage.*` settings over the environment's,
content-hashed names `photo.<sha10>.<ext>`) under `user/folioviv/shops/<shop>/` (`brand/`, `gallery/`, and future media-purpose
directories); files published before the package keep their key and address. Uploads stay off until media storage is configured.

## Start

```bash
corepack enable && pnpm install          # Node 22, pnpm 10 — also installs the pre-push hook
pre-commit install                         # once: the gitleaks and zizmor hooks on each commit
cp .env.example .env                       # a local PostgreSQL URL (a database of your own)
pnpm dev                                   # http://localhost:3000
pnpm run check                             # lint · typecheck · tests (what the hook and CI run)
```

The database tests run on a real PostgreSQL 16: CI's service, or a Testcontainers one locally (Docker).

## Inside

| Path            |                                                                                                                                                                                                                                                     |
| :-------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web`      | Next.js 16: the public page, sign-in (`@krizaka/ui/auth-layout`), the shop's day (appointments, plus the latest invoices and overdue count for members with invoice access), the administration (admin.folioviv.com), the BFF, the e-mail templates |
| `apps/mobile`   | the Expo skeleton (joins the workspace in the mobile phase)                                                                                                                                                                                         |
| `packages/core` | the domain, pure: money, GST/QST, the ledger, the return and its reconciliation, consent, the POS gate                                                                                                                                              |
| `packages/db`   | PostgreSQL schema (Drizzle), versioned SQL migrations with the rules the database enforces, the shop's operations                                                                                                                                   |

Rules for contributors and agents: [AGENTS.md](AGENTS.md). Security: [SECURITY.md](SECURITY.md).

<!-- krizaka:workflows:start -->

## Workflows

What runs in the Actions tab of this repository.

- **Bump @krizaka packages** (`bump-krizaka.yml`): Opens one auto-merged PR that bumps the @krizaka packages after a release. Runs when another repository triggers it, on demand.
- **CI** (`ci.yml`): Lint, tests and build of the repository. Runs on push, on every pull request, in the merge queue.
- **Dependabot auto-merge** (`dependabot-automerge.yml`): Auto-merges safe Dependabot updates. Runs on every pull request.
- **Desktop** (`desktop.yml`): Builds and checks the Mac app; a desktop tag builds the release. Runs on every pull request, on push.
- **Docs map** (`docs-map.yml`): Checks the docs map of the repository. Runs on every pull request.
- **Download videos** (`download-videos.yml`): Records the app videos for the download page. Runs on a schedule, on demand.
- **E2E pricing (dev, test card)** (`e2e-pricing.yml`): Walks the pricing journey on dev with the test card. Runs on demand.
- **Critical journeys** (`journeys.yml`): Runs the critical journeys; its gate is a required check. Runs on every pull request, in the merge queue, on push.
- **Language guards** (`lang-guards.yml`): Rust guards: rustfmt, clippy, cargo-deny, tests. Runs on every pull request, in the merge queue, on push.
- **Merge resolution** (`merge-resolution.yml`): Fails a PR that drops what main added without a deletion-explained line. Runs on every pull request.
- **Mobile CI** (`mobile-ci.yml`): Lint, tests and build of the mobile app. Runs on push, on every pull request, in the merge queue.
- **Release notes** (`release-notes.yml`): Writes the release notes. Runs on push.
- **Scorecard** (`scorecard.yml`): OpenSSF Scorecard of the repository. Runs when branch rules change, on a schedule, on demand.
- **Security scan** (`security.yml`): Secret scan (gitleaks) and workflow scan (zizmor); both are required checks. Runs on every pull request, in the merge queue, on push.
- **Update visual baselines** (`update-visual-baselines.yml`): Refreshes the visual baselines on demand. Runs on demand.
- **Visual regression** (`visual.yml`): Compares the main pages with their baselines; a required check. Runs on every pull request, in the merge queue.

<!-- krizaka:workflows:end -->

### CI sleep

- **Sleeps** while the repository variable `CI_SLEEP` is `true`: every scheduled run, the critical journeys, the visual comparison, the mobile app's checks and flows, the desktop app, the download videos, the Scorecard, the Rust guards, the pricing journey, and the image and build legs of CI. Their required checks still report (skipped passes, or a stand-in job).
- **Never sleeps**: lint, typecheck and tests of a pull request, SonarCloud, duplication, the `CI gate`, the secret and workflow scans, Dependabot auto-merge, the merge-resolution and docs-map checks.
- **Wake it**: `gh variable set CI_SLEEP --body false -R krizaka/folioviv` (unset or `false` is today's behaviour). `scripts/ci-sleep.test.mjs` fails when a workflow neither carries the condition nor is listed as staying awake.

## License

[FSL-1.1-ALv2](LICENSE.md) (Functional Source License, Apache-2.0 future licence) © Technologies Krizaka Inc. — read,
run, modify and self-host it for any purpose except offering a competing service; each version becomes Apache-2.0 two
years after its release. Commits before the licence change remain [Apache-2.0](LICENSE-APACHE) — see [NOTICE](NOTICE)
and ADR-012.
The Krizaka names and birds are not licensed: [trademark policy](https://github.com/krizaka/.github/blob/main/TRADEMARKS.md).

## Demo cast and hot-fix reproduction

One cast (`@krizaka/org`) and one idempotent seed serve local, CI, Maestro, the recorders and the dev deployment (krizaka/.github#356): the Saint-Henri walker Léa Beaulieu with her shop, her five clients and their dogs, Éric Tremblay (the Krizaka studio's owner) and Mira Haddad, the administrator — the same names as the deployed QA accounts. `apps/web/scripts/qa-accounts.mjs` gives the QA accounts the same persona names; `apps/web/lib/cast-drift.test.ts` fails if a persona's name is spelled anywhere else.

The three demo shops come with `pnpm run dev:seed-demos` (shops, pages, then each owner's `features.cahierStorefront`, `DEMO_OWNER_FLAGS`), with the fictional Saint-Henri directory. The dev deployment runs the same functions after each deploy, in its `seed-demos` job (`packages/db/src/demo-seed-job.ts`): it writes the demo shops and their `.test` owners only, applies no migration and prints counts. See [docs/ci-and-deploy.md](docs/ci-and-deploy.md).

**No junk user in the dev database.** Journeys sign in as a persona of the cast, or create their user at an `e2e-…@folioviv.test` address and delete it when they end (`apps/web/e2e/journeys/own-users.mjs`). `scripts/ci-journeys-run.sh` checks that the users after a run equal the users before, so a journey that leaves one fails the suite. On the dev deployment, from a trusted machine: `DATABASE_URL=… BASE_URL=<dev url> bash scripts/ci-journeys-run.sh --project=critical`, then, read-only, `QA_USER_EMAIL=… QA_ADMIN_EMAIL=… pnpm --filter @folioviv/web exec tsx scripts/journey-users.mjs list` (the cast e-mails from the `APP_QA_*` secrets) must print `0 user(s) outside the cast`. The seed takes those e-mails from the environment on a shared host, never a built-in address. Every fixture account of the seeds maps to a persona of the cast by its local part on a `.test` domain (`FIXTURE_PERSONAS` in `apps/web/scripts/seed-cast.mjs`; `dev:seed` gives each unnamed one its persona's name); the demo directory's shop owners (`<slug>@folioviv.test`) are reported apart by `list`.

**Reproduce a hot fix locally**: start a Postgres (`docker run -d -p 5432:5432 -e POSTGRES_USER=folioviv -e POSTGRES_PASSWORD=folioviv -e POSTGRES_DB=folioviv postgres:17-alpine`), `export DATABASE_URL=postgres://folioviv:folioviv@localhost:5432/folioviv`, `pnpm run dev:seed`, `pnpm dev`, and sign in as `lea.beaulieu@folioviv.test` (local password `local-cast-password-0123`). `dev:seed --check` compares the counts per table with `apps/web/scripts/cast-fingerprint.json`; the dev database refuses GitHub's runners (and is not opened to their ranges), so the dev seed runs **from a trusted machine** with the same `--check` (exact on a local database; on the lived-in dev one, « everything recorded is there »): the maintainers' `seed-dev.sh folioviv` reads the credentials at run time and prints none.

## Manual tools

Scripts a person runs by hand (ADR-026: nothing runs unlisted). Each opens with a header that says why, how to run it and who owns it. The shared pieces they import (`scripts/lib/take.mjs`, `scripts/lib/krizaka-shop.mjs`, `scripts/e2e-shoot.mjs`) are tested libraries, not tools.

| Script                                     | What it does                                                                                             |
| :----------------------------------------- | :------------------------------------------------------------------------------------------------------- |
| `apps/web/scripts/seed-krizaka.mjs`        | seeds the « Krizaka (démo) » first-client shop on one deployment                                         |
| `apps/web/scripts/apply-shop-template.mjs` | puts a storefront template on a shop by slug (recorders)                                                 |
| `apps/web/scripts/enrich-saint-henri.mjs`  | gives the Saint-Henri walker persona her storefront on one deployment                                    |
| `apps/web/scripts/publish-home-media.mjs`  | publishes the home's recordings and stills to the CDN and writes their names (dry run without `--write`) |
| `apps/web/scripts/qa-reset-walker.mjs`     | resets the walker persona's dev data before a recording                                                  |
| `apps/web/scripts/seed-staff.mjs`          | gives a tester a staff/manager account in a shop (sign-up is closed)                                     |
| `apps/web/scripts/seed-staff-day.mjs`      | adds a booking to a staff member's day (run seed-staff first)                                            |
| `apps/web/scripts/explore-plan.mjs`        | prints the query plan and timings of Explorer's search on a synthetic set (ADR-006)                      |
| `scripts/record-journey.mjs`               | records the continuous phone take of the walker's journey on a running deployment                        |
| `scripts/record-krizaka-first-client.mjs`  | records the four narrated « Krizaka, first client » walkthroughs on dev                                  |
| `scripts/setup-krizaka-shop.mjs`           | sets up Krizaka's page through the owner console (folioviv#489)                                          |

## Tests

Unit tests (`pnpm test`), the page audit and the **page journeys** (`apps/web/e2e/visual/journeys.visual.mjs`: the landing, a shop page, a service, sign-in and the walker's day, as the seeded cast; pixels of whole pages taken in CI only). To update a baseline run Actions > _Update visual baselines_ on your branch; how the layers work and how to read a diff: [krizaka/.github docs/standards/ui-testing.md](https://github.com/krizaka/.github/blob/main/docs/standards/ui-testing.md).
