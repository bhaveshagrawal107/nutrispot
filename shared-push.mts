// Shared Web Push dispatcher (lazy dynamic import of web-push + externalized in netlify.toml)
import { getDB } from "./db.mts";

export function getVapidKeys() {
  const pub = Netlify.env.get("VAPID_PUBLIC_KEY") || "";
  const priv = Netlify.env.get("VAPID_PRIVATE_KEY") || "";
  const subj = Netlify.env.get("VAPID_SUBJECT") || "mailto:bhaveshagrawal107@gmail.com";
  if (!pub || !priv) return null;
  return { pub, priv, subj };
}

export async function dispatchPushToUsers(payload: { title: string; body: string; url?: string }, userId: string | null = null) {
  const keys = getVapidKeys();
  if (!keys) return { configured: false, sent: 0 };

  const mod: any = await import("web-push");
  const webpush = mod.default || mod;
  webpush.setVapidDetails(keys.subj, keys.pub, keys.priv);

  const db = getDB();
  const subs = userId
    ? await db.sql`SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = ${userId} LIMIT 50`
    : await db.sql`SELECT id, endpoint, p256dh, auth FROM push_subscriptions LIMIT 200`;
  let sent = 0;
  for (const s of subs as Record<string, any>[]) {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify(payload)
      );
      sent++;
    } catch (err: any) {
      if (err && (err.statusCode === 404 || err.statusCode === 410)) {
        await db.sql`DELETE FROM push_subscriptions WHERE id = ${s.id}`;
      }
    }
  }
  return { configured: true, sent };
}
