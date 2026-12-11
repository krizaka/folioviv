import { clientRequestFileRef, removeClientRequestFile } from "@folioviv/db";
import { z } from "zod";

import { requireOwnClient } from "@/lib/access";
import { removeStoredFiles } from "@/lib/client-requests";
import { db } from "@/lib/db";
import { handle, readJson, refuse } from "@/lib/http";
import { privateMediaStorage } from "@/lib/media-storage";
import { requestFileLink } from "@/lib/media-upload";

export const dynamic = "force-dynamic";

/**
 * Opens one file of a request (folioviv#353): the client's own file only (404 for anyone else), then a redirect to a link signed for a
 * few minutes — the zone is private, no permanent address exists. A file still on its old public address answers 404 until it is moved.
 */
export const GET = (req: Request, { params }: { params: Promise<{ id: string; fileId: string }> }) =>
  handle(async () => {
    const { id, fileId } = await params;
    const clientId = new URL(req.url).searchParams.get("clientId") ?? "";
    if (!z.uuid().safeParse(clientId).success) {
      throw refuse(400, "BAD_REQUEST", "clientId expected");
    }
    const { client } = await requireOwnClient(req, clientId);
    const key = await clientRequestFileRef(db(), client.id, z.uuid().parse(id), z.uuid().parse(fileId));
    const media = await privateMediaStorage();
    if (!media) {
      throw refuse(503, "UPLOAD_UNAVAILABLE", "media storage is not configured");
    }
    const link = await requestFileLink(media, key);
    if (!link) {
      throw refuse(404, "NOT_FOUND", "Not found");
    }
    return new Response(null, { status: 302, headers: { location: link, "cache-control": "no-store" } });
  });

/** Removes one file of a request, from the storage too. */
export const DELETE = (req: Request, { params }: { params: Promise<{ id: string; fileId: string }> }) =>
  handle(async () => {
    const { id, fileId } = await params;
    const { clientId } = await readJson(req, z.object({ clientId: z.uuid() }));
    const { client } = await requireOwnClient(req, clientId);
    const url = await removeClientRequestFile(db(), client.id, z.uuid().parse(id), z.uuid().parse(fileId));
    if (url) await removeStoredFiles([url]);
    return Response.json({ ok: true });
  });
