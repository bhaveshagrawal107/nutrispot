// ==========================================================================
// NUTRISPOT - OBJECT STORAGE MEDIA API (Netlify Blobs: "nutrispot-media")
// Stores compressed meal, kitchen, and surplus photos outside Postgres JSONB.
// Routes:
//   POST   /api/media/upload    (owner or admin session required)
//   GET    /api/media/*         (serves public validated image keys cleanly)
//   DELETE /api/media/*         (blob owner or admin only)
// ==========================================================================

import type { Config, Context } from "@netlify/functions";
import { getStore } from "@netlify/blobs";
import { checkOrigin, genId, getDB, getSessionUser } from "./_shared/db.mts";

const STORE_NAME = "nutrispot-media";
const KEY_RE = /^(meals|kitchens|surplus)\/[a-z0-9-]+\.(jpg|png|webp)$/;
const MAX_BYTES = 1_500_000; // 1.5 MB max per compressed photo

const MIME_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp"
};
const EXT_MIME: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp"
};

function parseDataUrl(dataUrl: string): { mime: string; ext: string; bytes: Buffer } | null {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl.trim());
  if (!m) return null;
  const mime = m[1];
  const ext = MIME_EXT[mime];
  if (!ext) return null;
  const bytes = Buffer.from(m[2], "base64");
  if (!bytes.length || bytes.length > MAX_BYTES) return null;
  return { mime, ext, bytes };
}

export default async (req: Request, _ctx: Context) => {
  if (!checkOrigin(req)) {
    return Response.json({ error: "Forbidden cross-origin request." }, { status: 403 });
  }
  const url = new URL(req.url);
  const sub = url.pathname.replace(/^\/api\/media\/?/, "").replace(/\/$/, "");
  const store = getStore({ name: STORE_NAME, consistency: "strong" });
  const db = getDB();

  try {
    // POST /api/media/upload
    if (sub === "upload" && req.method === "POST") {
      const user = await getSessionUser(req);
      if (!user) return Response.json({ error: "Please log in to upload photos." }, { status: 401 });
      if (user.role !== "owner" && user.role !== "admin") {
        return Response.json({ error: "Only mess owners or admins can upload mess photos." }, { status: 403 });
      }
      const body = await req.json().catch(() => ({}));
      const folder = String(body.folder || "meals");
      if (!["meals", "kitchens", "surplus"].includes(folder)) {
        return Response.json({ error: "Invalid media folder." }, { status: 400 });
      }
      const parsed = parseDataUrl(String(body.dataUrl || ""));
      if (!parsed) {
        return Response.json({ error: "Invalid image. Use compressed JPEG/PNG/WebP under 1.5 MB." }, { status: 400 });
      }
      const key = `${folder}/${genId("img")}.${parsed.ext}`;
      const ab = parsed.bytes.buffer.slice(parsed.bytes.byteOffset, parsed.bytes.byteOffset + parsed.bytes.byteLength);
      await store.set(key, ab, {
        metadata: { ownerId: user.id, contentType: parsed.mime, folder }
      });
      await db.sql`
        INSERT INTO media_assets (blob_key, owner_id, folder, content_type, size_bytes)
        VALUES (${key}, ${user.id}, ${folder}, ${parsed.mime}, ${parsed.bytes.length})
      `;
      return Response.json({ key, url: `/api/media/${key}`, sizeBytes: parsed.bytes.length }, { status: 201 });
    }

    // Validate safe key for GET / DELETE
    if (!KEY_RE.test(sub)) {
      return Response.json({ error: "Media key not found." }, { status: 404 });
    }

    // GET /api/media/:folder/:file
    if (req.method === "GET") {
      const blob = await store.get(sub, { type: "arrayBuffer" });
      if (blob === null) return Response.json({ error: "Image not found." }, { status: 404 });
      const ext = sub.split(".").pop() || "jpg";
      return new Response(blob, {
        status: 200,
        headers: {
          "Content-Type": EXT_MIME[ext] || "image/jpeg",
          "Cache-Control": "public, max-age=31536000, immutable",
          "X-Content-Type-Options": "nosniff"
        }
      });
    }

    // DELETE /api/media/:folder/:file
    if (req.method === "DELETE") {
      const user = await getSessionUser(req);
      if (!user) return Response.json({ error: "Unauthorized." }, { status: 401 });
      const rows = await db.sql`SELECT owner_id FROM media_assets WHERE blob_key = ${sub} LIMIT 1`;
      if (!rows.length) return Response.json({ error: "Media record not found." }, { status: 404 });
      if (user.role !== "admin" && (rows[0] as any).owner_id !== user.id) {
        return Response.json({ error: "You can only delete your own photos." }, { status: 403 });
      }
      await store.delete(sub);
      await db.sql`DELETE FROM media_assets WHERE blob_key = ${sub}`;
      return Response.json({ ok: true });
    }

    return Response.json({ error: "Method not allowed." }, { status: 405 });
  } catch (err) {
    console.error("Media API error:", err);
    return Response.json({ error: err instanceof Error ? err.message : "Media storage error." }, { status: 500 });
  }
};

export const config: Config = {
  path: "/api/media/*"
};
