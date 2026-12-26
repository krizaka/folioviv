// The export check of the public build (krizaka-internal#4626): the routes against lib/public-build/routes.mjs, then the
// shared guard of @krizaka/config (`krizaka-export-guard`, krizaka-internal#4623) for everything the pages carry.
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  PUBLIC_ASSET_PAGES,
  PUBLIC_OUT_DIR,
  PUBLIC_ROOT_LOCALE,
  PUBLIC_ROUTES,
  PUBLIC_SITE_FILES,
} from "../lib/public-build/routes.mjs";

/** The page the host answers for an address the export does not hold (`error_document` of deploy/digitalocean/www.app.yaml). */
const NOT_FOUND_PAGE = "404.html";
/** HTML that is not a route: that 404 page (Next writes it twice) and the HTML files of public/. */
const NOT_ROUTES = new Set(["/404", "/_not-found", ...PUBLIC_ASSET_PAGES]);

function files(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
}

/** `fr/docs/index.html` and `fr/docs.html` are the route `/fr/docs`. */
export function routeOf(dir, file) {
  const rel = relative(dir, file)
    .replaceAll("\\", "/")
    .replace(/\.html$/, "");
  const route = `/${rel.replace(/(^|\/)index$/, "")}`.replace(/\/$/, "");
  return route === "" ? "/" : route;
}

/** The route problems of an export folder (empty = it holds exactly the public routes). */
export function checkRoutes(dir) {
  const found = files(dir)
    .filter((f) => f.endsWith(".html"))
    .map((f) => routeOf(dir, f))
    .filter((r) => !NOT_ROUTES.has(r));
  const problems = [];
  for (const route of found) {
    if (!PUBLIC_ROUTES.includes(route)) {
      problems.push(`route outside the public list: ${route}`);
    }
  }
  for (const route of PUBLIC_ROUTES) {
    if (!found.includes(route)) {
      problems.push(`missing public route: ${route}`);
    }
  }
  return problems;
}

/** `/` is the home itself, never a page that sends elsewhere: the host answers it by name (krizaka-internal#6508). */
function checkRootPage(dir) {
  const [root, home] = [join(dir, "index.html"), join(dir, PUBLIC_ROOT_LOCALE, "index.html")];
  // A missing page is said by the routes.
  const differs = existsSync(root) && existsSync(home) && !readFileSync(root).equals(readFileSync(home));
  return differs ? [`/ is not the home of /${PUBLIC_ROOT_LOCALE}`] : [];
}

const checkNotFoundPage = (dir) =>
  existsSync(join(dir, NOT_FOUND_PAGE)) ? [] : [`missing 404 page: ${NOT_FOUND_PAGE}`];

const SIGN_UP_PATH = /\/sign-up(?![\w-])/;

/** No page leads to sign-up, nor the `.txt` its router reads. The shared guard refuses sign-in and does not know this address. */
const checkNoSignUp = (dir) =>
  files(dir)
    .filter((file) => /\.(?:html|txt)$/.test(file) && SIGN_UP_PATH.test(readFileSync(file, "utf8")))
    .map((file) => `sign-up link in ${relative(dir, file).replaceAll("\\", "/")}`);

/** The public site is open to search engines (krizaka-internal#8504): a build without its indexing setting would take it out of them. */
const checkIndexed = (dir) =>
  files(dir)
    .filter((file) => file.endsWith(".html") && PUBLIC_ROUTES.includes(routeOf(dir, file)))
    .filter((file) => readFileSync(file, "utf8").includes('<meta name="robots" content="noindex'))
    .map((file) => `closed to search engines: ${routeOf(dir, file)}`);

const checkSiteFiles = (dir) =>
  PUBLIC_SITE_FILES.filter((file) => (statSync(join(dir, file), { throwIfNoEntry: false })?.size ?? 0) === 0).map(
    (file) => `missing or empty file: ${file}`,
  );

/** The sitemap names the pages of the export, each at its own address (`/` is the home of its language), and no other. */
function checkSitemap(dir) {
  const file = join(dir, "sitemap.xml");
  const text = existsSync(file) ? readFileSync(file, "utf8") : "";
  if (!text) {
    return []; // said by the files
  }
  const listed = [...text.matchAll(/<loc>([^<]*)<\/loc>/g)].map(([, url]) => new URL(url).pathname.replace(/\/$/, ""));
  const pages = PUBLIC_ROUTES.filter((route) => route !== "/");
  return [
    ...listed.filter((path) => !pages.includes(path)).map((path) => `sitemap.xml lists ${path}`),
    ...pages.filter((path) => !listed.includes(path)).map((path) => `sitemap.xml forgets ${path}`),
  ];
}

/** Everything this repository asks of an export folder (empty = it may be served, once the shared guard agrees). */
export const exportProblems = (dir) =>
  [checkRoutes, checkRootPage, checkNotFoundPage, checkSiteFiles, checkSitemap, checkNoSignUp, checkIndexed].flatMap(
    (check) => check(dir),
  );

/** The export folder named on the command line, bounded to the app: a path that leaves it is refused, never read. */
export function exportDirOf(arg, appDir) {
  const dir = resolve(appDir, arg ?? PUBLIC_OUT_DIR);
  const rel = relative(appDir, dir);
  if (rel.startsWith("..") || isAbsolute(rel)) {
    throw new Error(`export folder outside the app: ${arg}`);
  }
  return dir;
}

/** The shared guard's bin, in the app's dependencies: run by this node, never looked up on the PATH. */
export const GUARD_BIN = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../node_modules/@krizaka/config/bin/krizaka-export-guard.mjs",
);

/** The argv of `krizaka-export-guard` for Folioviv: its status and retired code names come from @krizaka/org (the bin cannot import that ESM-only package itself). */
export function guardArgs(dir, orgModule) {
  // The folder is a path inside the app, never an option: only path characters, and `./` in front so a name never reads as a flag.
  if (!/^[\w.][\w.-]*(?:\/[\w.-]+)*$/.test(dir)) {
    throw new Error(`export folder is not a plain relative path: ${dir}`);
  }
  const status = orgModule.org.products.find((p) => p.id === "folioviv")?.status;
  if (!status) {
    throw new Error("folioviv has no status in @krizaka/org");
  }
  const codeNames = Object.keys(orgModule.CODE_NAMES).flatMap((name) => ["--code-name", name]);
  return [`./${dir}`, "--product", "folioviv", "--status", status, ...codeNames];
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const appDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const dir = exportDirOf(process.argv[2], appDir);
  const problems = exportProblems(dir);
  if (problems.length) {
    console.error(problems.map((p) => `✗ ${p}`).join("\n"));
    process.exit(1);
  }
  const org = await import("@krizaka/org");
  // The bin reads a folder inside its working directory: the app.
  const run = spawnSync(process.execPath, [GUARD_BIN, ...guardArgs(relative(appDir, dir), org)], {
    cwd: appDir,
    stdio: "inherit",
  });
  process.exit(run.status ?? 1);
}
