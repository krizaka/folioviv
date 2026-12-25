// The POST_DEPLOY job of the folioviv-dev app (`node seed-demos.mjs`, bundled by the Dockerfile; krizaka-internal#8204).
//
// It ends with 0 even when it failed, on purpose: DigitalOcean's documentation does not say what a failing POST_DEPLOY job does to the
// deployment, and App Platform has automatic rollbacks. A demo seed must not take the site down, so a failure is an ERROR line in the job's log.
import { pg, poolConfig } from "./client";
import { runDemoSeedJob } from "./demo-seed-job";

const { APP_ENVIRONMENT, DATABASE_URL = "", DATABASE_CA_CERT } = process.env;

await runDemoSeedJob({
  environment: APP_ENVIRONMENT,
  // One connection: the pool of the dev database holds two and the site uses one. The waits are bounded, so a lost database ends the job.
  openPool: () =>
    new pg.Pool({
      ...poolConfig(DATABASE_URL, DATABASE_CA_CERT, 1),
      connectionTimeoutMillis: 15_000,
      query_timeout: 60_000,
    }),
  now: new Date(),
  print: (line) => console.log(line),
});
process.exit(0);
