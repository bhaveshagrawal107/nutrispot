// ==========================================================================
// NUTRISPOT - WEB PUSH NOTIFICATIONS API (/api/push/*)
// Uses standard Web Push (VAPID) with web-push npm package when
// VAPID_PUBLIC_KEY & VAPID_PRIVATE_KEY env vars are set in Netlify.
// Never hardcodes private VAPID keys in code!
// ==========================================================================

import type { Config, Context } from "@netlify/functions";
import { checkOrigin, genId, getDB, getSessionUser } from "./_shared/db.mts";
import { dispatchPushToUsers, getVapidKeys } from "./_shared/push.mts";

export default async (req: Request, _ctx: Context) => {
  if (!checkOrigin(req)) {
    return Response.json({ error: "Forbidden cross-origin request." }, { status: 403 });
  }
  const url = new URL(req.url);
  const sub = url.pathname.replace(/^\/api\/push\/?/, "").replace(/\/$/, "");
  const vapid = getVapidKeys();
  const configured = Boolean(vapid);
  const db = getDB();

  try {
    // GET /api/push/public-key
    if (sub === "public-key" && req.method === "GET") {
      return Response.json({ configured, publicKey: vapid ? vapid.pub : null });
    }

    const user = await getSessionUser(req);
    if (!user) return Response.json({ error: "Please log in first." }, { status: 401 });

    // POST /api/push/subscribe
    if (sub === "subscribe" && req.method === "POST") {
      const body = await req.json().catch(() => ({}));
      const endpoint = String(body.endpoint || "").trim();
      const p256dh = String(body.keys?.p256dh || "").trim();
      const auth = String(body.keys?.auth || "").trim();
      if (!endpoint || !p256dh || !auth) {
        return Response.json({ error: "Invalid PushSubscription object." }, { status: 400 });
      }
      const id = genId("ps");
      await db.sql`
        INSERT INTO push_subscriptions (id, user_id, endpoint, p256dh, auth)
        VALUES (${id}, ${user.id}, ${endpoint}, ${p256dh}, ${auth})
        ON CONFLICT (endpoint) DO UPDATE SET user_id = EXCLUDED.user_id, p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth
      `;
      return Response.json({ ok: true, configured }, { status: 201 });
    }

    // DELETE /api/push/subscribe
    if (sub === "subscribe" && req.method === "DELETE") {
      const body = await req.json().catch(() => ({}));
      const endpoint = String(body.endpoint || "").trim();
      if (endpoint) {
        await db.sql`DELETE FROM push_subscriptions WHERE endpoint = ${endpoint} AND user_id = ${user.id}`;
      } else {
        await db.sql`DELETE FROM push_subscriptions WHERE user_id = ${user.id}`;
      }
      return Response.json({ ok: true });
    }

    // POST /api/push/test
    if (sub === "test" && req.method === "POST") {
      if (!configured) {
        return Response.json({
          configured: false,
          sent: 0,
          message: "Background Web Push requires VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY env vars in Netlify. Foreground browser alerts still work."
        });
      }
      const res = await dispatchPushToUsers(
        { title: "NutriSpot Alerts Active", body: "You'll get instant menu & waiting time updates!", url: "/student.html" },
        user.id
      );
      return Response.json(res);
    }

    return Response.json({ error: "Push route not found." }, { status: 404 });
  } catch (err) {
    console.error("Push API error:", err);
    return Response.json({ error: err instanceof Error ? err.message : "Push error." }, { status: 500 });
  }
};

export const config: Config = {
  path: "/api/push/*"
};
