/**
 * `pnpm run request-files:move`: moves the clients' request files from the public zone to the private one (folioviv#353), then their
 * old public addresses answer 404. Needs DATABASE_URL, the public (`MEDIA_STORAGE_*`) and private (`MEDIA_PRIVATE_*`) zones. Safe to run
 * again: a file already moved no longer has an `https://` address. Prints counts only, never an address or a key.
 */
import { mediaStorage, privateMediaStorage } from "../lib/media-storage";
import { moveRequestFilesToPrivate } from "../lib/move-request-files";
import { pool, query } from "../lib/db";

const publicZone = await mediaStorage();
const privateZone = await privateMediaStorage();
if (!publicZone || !privateZone) {
  console.error("both the public and the private media zones must be configured");
  process.exit(1);
}
const files = await query<{ id: string; shopId: string; requestId: string; url: string }>(
  `SELECT f.id, c.shop_id AS "shopId", f.request_id AS "requestId", f.url
     FROM client_request_files f
     JOIN client_requests r ON r.id = f.request_id
     JOIN clients c ON c.id = r.client_id
    WHERE f.url LIKE 'https://%'
    ORDER BY f.created_at, f.id
    LIMIT 1000`,
  [],
);
const { moved, failed } = await moveRequestFilesToPrivate({
  files,
  publicZone,
  privateZone,
  keep: async (id, key) => {
    await query("UPDATE client_request_files SET url = $2 WHERE id = $1", [id, key]);
  },
});
console.log(`moved ${moved.length}, failed ${failed.length}, of ${files.length}`);
await pool().end();
process.exit(failed.length ? 1 : 0);
