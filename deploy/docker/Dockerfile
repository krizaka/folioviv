# -------------------------------------------------------------
# Folioviv web — production image: the Next.js standalone server (apps/web). The SQL migrations travel inside it and are applied
# at start on a direct connection (lib/db.ts, instrumentation.ts). Built by App Platform from deploy/digitalocean/app.yaml.
# -------------------------------------------------------------
FROM node:22-alpine@sha256:1314fb30ec37592d5845e5a160d522c0e680972aa534549940b8d73bde88481a AS base
# The distribution's security fixes land between two digest bumps of the base image (CVE-2026-85091, zlib, krizaka-internal#2773).
RUN apk upgrade --no-cache --available \
    && apk add --no-cache libc6-compat \
    && corepack enable
WORKDIR /app

# 1. Dependencies, from the lockfile only
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json ./apps/web/
COPY packages/core/package.json ./packages/core/
COPY packages/db/package.json ./packages/db/
RUN pnpm install --frozen-lockfile --ignore-scripts

# 2. Build
FROM base AS builder
COPY --from=deps /app ./
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1 NODE_ENV=production
# Settings inlined or read at build (App Platform passes them as build arguments): the commit shown as the version, and
# whether search engines may index the deployment (off on every dev one). App Platform builds this file once per component, with that
# component's variables only: a job passes none, so what the build refuses empty has a default, the closed one (krizaka-internal#8218).
ARG APP_COMMIT_SHA
ARG APP_SEARCH_INDEXING=off
ENV APP_COMMIT_SHA=$APP_COMMIT_SHA APP_SEARCH_INDEXING=$APP_SEARCH_INDEXING
# Then the two jobs of folioviv-dev, each one bundled file run by `node`: the nightly schema check (krizaka-internal#4233) and the
# demo seed after a deploy (krizaka-internal#8204).
RUN pnpm --filter @folioviv/web build \
    && pnpm --filter @folioviv/db exec esbuild schema-drift=src/schema-drift-cli.ts seed-demos=src/demo-seed-job-cli.ts \
    --bundle --platform=node --format=esm --target=node22 \
    --banner:js="import{createRequire}from'node:module';const require=createRequire(import.meta.url);" \
    --outdir=/app/dist --out-extension:.js=.mjs

# 3. Run
FROM node:22-alpine@sha256:1314fb30ec37592d5845e5a160d522c0e680972aa534549940b8d73bde88481a AS runner
# The shipped image takes the distribution's security fixes too (krizaka-internal#2773).
RUN apk upgrade --no-cache --available
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
# The runtime starts `node` only: npm and corepack (and the dependencies they bundle, flagged by the image scan) are not shipped.
RUN addgroup --system --gid 1001 nodejs \
    && adduser --system --uid 1001 nextjs \
    && rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
    /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack
COPY --from=builder --chown=nextjs:nodejs /app/apps/web/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/apps/web/.next/static ./apps/web/.next/static
# E-mail templates are read from disk at run time (data, not code); the migrations are applied at start.
COPY --from=builder --chown=nextjs:nodejs /app/apps/web/public ./apps/web/public
COPY --from=builder --chown=nextjs:nodejs /app/apps/web/mail-templates ./apps/web/mail-templates
COPY --from=builder --chown=nextjs:nodejs /app/packages/db/drizzle ./packages/db/drizzle
COPY --from=builder --chown=nextjs:nodejs /app/dist/schema-drift.mjs /app/dist/seed-demos.mjs ./
USER nextjs
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider "http://localhost:3000/api/healthz" || exit 1
CMD ["node", "apps/web/server.js"]
