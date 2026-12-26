# The waiting page of www.folioviv.com

What a visitor of www.folioviv.com receives until the public export opens (krizaka-internal#4705): the finished files, in `site/`, copied
byte for byte from the live site on 2026-12-25 (krizaka-internal#7954). They are the output of a Next.js build made elsewhere: never edit
one by hand.

| File             | What                                                                                                         |
| ---------------- | ------------------------------------------------------------------------------------------------------------ |
| `site/`          | the page, French and English, its 404 page, its fonts, its social card, `robots.txt`, `sitemap.xml`          |
| `site.sha256`    | the hash of each file (`cd site && shasum -a 256 -c ../site.sha256`)                                         |
| `build.mjs`      | `pnpm run build`: refuses a changed, missing or unlisted file, then writes `out/`                            |
| `check-live.mjs` | `node check-live.mjs https://www.folioviv.com`: compares every file online with this folder, changes nothing |

**Why the files and not their source.** The source plays its reel in a raw `<video>`, which this repository refuses (`no-raw-video`), and
its `@krizaka` packages would move with every release: both would change a page that must stay as it is.

**Deploy.** `deploy/digitalocean/www.app.yaml`, applied only by `.github/workflows/folioviv-www-apply.yml` after the founder's `approve`.
When the public export replaces the page, this folder is deleted.
