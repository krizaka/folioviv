import { CONSENT_TEXT_VERSION, eraseClient, eraseClientRequests } from "@folioviv/db";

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

/** The erasure of a client (Loi 25): their requests and the files of those requests go first, then the file is blanked. */
export async function eraseClientEverywhere(clientId: string): Promise<boolean> {
  await removeStoredFiles(await eraseClientRequests(db(), clientId));
  return eraseClient(db(), clientId, CONSENT_TEXT_VERSION);
}
