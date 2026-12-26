import { CONSENT_TEXT_VERSION, eraseClient, eraseClientRequests, type TransactionQuery } from "@folioviv/db";

import { db } from "./db";
import { type MediaStorage, mediaStorage, privateMediaStorage } from "./media-storage";
import { deleteStored, deleteStoredKey } from "./media-upload";

const isLegacyAddress = (ref: string) => ref.startsWith("https://");

/**
 * Removes files from the media storage, best effort: a failure is logged with the reference, never the key (folioviv#210). A reference
 * is a key of the private zone, or — until moved (folioviv#353) — an address of the old public zone.
 */
export async function removeStoredFiles(refs: readonly string[]): Promise<void> {
  if (!refs.length) {
    return;
  }
  const privateZone = await privateMediaStorage().catch(() => null);
  const publicZone = refs.some(isLegacyAddress) ? await mediaStorage().catch(() => null) : null;
  for (const ref of refs) {
    const removed = await removeOne(ref, isLegacyAddress(ref) ? publicZone : privateZone);
    if (!removed) {
      console.error("[folioviv] a request file could not be removed from the storage");
    }
  }
}

async function removeOne(ref: string, zone: MediaStorage | null): Promise<boolean> {
  if (!zone) {
    return false;
  }
  const remove = isLegacyAddress(ref) ? deleteStored : deleteStoredKey;
  return remove(zone, ref).catch(() => false);
}

/** The erasure of a client inside the caller's transaction: undone with it. Answers their requests' files, to remove once it is committed (`removeStoredFiles`). */
export async function eraseClientWithin(run: TransactionQuery, clientId: string): Promise<string[]> {
  const files = await run<{ url: string }>(
    "SELECT f.url FROM client_request_files f JOIN client_requests r ON r.id = f.request_id WHERE r.client_id = $1",
    [clientId],
  );
  await eraseClient(db(), clientId, CONSENT_TEXT_VERSION, run);
  return files.map((file) => file.url);
}

/** The erasure of a client (Loi 25): their requests and the files of those requests go first, then the file is blanked. */
export async function eraseClientEverywhere(clientId: string): Promise<boolean> {
  await removeStoredFiles(await eraseClientRequests(db(), clientId));
  return eraseClient(db(), clientId, CONSENT_TEXT_VERSION);
}
