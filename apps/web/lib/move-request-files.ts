import type { MediaStorage } from "./media-storage";
import { storeRequestFile } from "./media-upload";

/** A request file still on its old public address (folioviv#353). */
export interface PublicRequestFile {
  id: string;
  shopId: string;
  requestId: string;
  url: string;
}

export interface RequestFileMove {
  files: readonly PublicRequestFile[];
  publicZone: MediaStorage;
  privateZone: MediaStorage;
  /** Records the new key of a file (the row stops pointing at the public address). */
  keep(fileId: string, key: string): Promise<void>;
}

/** One file: copy, record, delete the public copy. Throws when the public file cannot be read; nothing is lost then. */
async function moveOne(move: RequestFileMove, file: PublicRequestFile): Promise<void> {
  const oldKey = move.publicZone.keyOf(file.url);
  const object = oldKey ? await move.publicZone.storage.get(oldKey) : null;
  if (!oldKey || !object) {
    throw new Error("no such public file");
  }
  const stored = await storeRequestFile(move.privateZone, file.shopId, file.requestId, object.bytes);
  await move.keep(file.id, stored.key);
  await move.publicZone.storage.delete(oldKey);
}

/**
 * Moves the files of the requests from the public zone to the private one: copy, record the key, then delete the public copy — in that
 * order, so a failure leaves the file readable in one place at least. Idempotent: a file already moved is not in `files`. Answers the
 * ids it moved and the ids it could not (their public copy is left, for the next run).
 */
export async function moveRequestFilesToPrivate(move: RequestFileMove): Promise<{ moved: string[]; failed: string[] }> {
  const results = await Promise.all(
    move.files.map((file) =>
      moveOne(move, file).then(
        () => ({ id: file.id, ok: true }),
        () => ({ id: file.id, ok: false }),
      ),
    ),
  );
  return {
    moved: results.filter((r) => r.ok).map((r) => r.id),
    failed: results.filter((r) => !r.ok).map((r) => r.id),
  };
}
