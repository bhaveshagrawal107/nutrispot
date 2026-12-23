// ==========================================================================
// NUTRISPOT - RAZORPAY-READY PAYMENTS API (/api/payments/*)
// Never fakes paid online transactions!
// - If RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET env vars exist: creates a real
//   Razorpay order & verifies HMAC-SHA256 payment signatures server-side.
// - Otherwise: honestly reports configured=false and records pay_at_mess / cod.
// ==========================================================================

import type { Config, Context } from "@netlify/functions";
import { createHmac, timingSafeEqual } from "node:crypto";
import { checkOrigin, genId, getDB, getSessionUser, rowToBooking } from "./_shared/db.mts";

export default async (req: Request, _ctx: Context) => {
  if (!checkOrigin(req)) {
    return Response.json({ error: "Forbidden cross-origin request." }, { status: 403 });
  }
  const url = new URL(req.url);
  const sub = url.pathname.replace(/^\/api\/payments\/?/, "").replace(/\/$/, "");
  const keyId = Netlify.env.get("RAZORPAY_KEY_ID") || "";
  const keySecret = Netlify.env.get("RAZORPAY_KEY_SECRET") || "";
  const configured = Boolean(keyId && keySecret);
  const db = getDB();

  try {
    // GET /api/payments/status
    if (sub === "status" && req.method === "GET") {
      return Response.json({
        configured,
        provider: "razorpay",
        keyId: configured ? keyId : null // Public Key ID only — secret NEVER leaves server!
      });
    }

    const user = await getSessionUser(req);
    if (!user) return Response.json({ error: "Please log in first." }, { status: 401 });
    if (user.role !== "student") return Response.json({ error: "Only students can pay for meal bookings." }, { status: 403 });

    // POST /api/payments/create-order
    if (sub === "create-order" && req.method === "POST") {
      const body = await req.json().catch(() => ({}));
      const messId = String(body.messId || "");
      const mRows = await db.sql`SELECT id, name, pricing, delivery_fee FROM messes WHERE id = ${messId} LIMIT 1`;
      if (!mRows.length) return Response.json({ error: "Mess not found." }, { status: 404 });
      const mess = mRows[0] as Record<string, any>;
      const meal = ["breakfast", "lunch", "dinner", "snacks"].includes(body.mealType) ? body.mealType : "lunch";
      const orderMode = ["dine-in", "takeaway", "delivery"].includes(body.orderMode) ? body.orderMode : "dine-in";
      const base = Number((mess.pricing && (mess.pricing[meal] || mess.pricing.perPlate)) || 70);
      const fee = orderMode === "delivery" ? Number(mess.delivery_fee || 0) : 0;
      const amount = Math.max(1, base + fee); // Calculated server-side!
      const amountPaise = Math.round(amount * 100);

      if (!configured) {
        return Response.json({
          configured: false,
          amount,
          amountPaise,
          currency: "INR",
          message: "Online UPI/Card gateway requires RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET env vars in Netlify. Use Pay at Mess / COD."
        }, { status: 503 });
      }

      // Real Razorpay Order API call
      const authHeader = "Basic " + Buffer.from(`${keyId}:${keySecret}`).toString("base64");
      const rzpRes = await fetch("https://api.razorpay.com/v1/orders", {
        method: "POST",
        headers: { Authorization: authHeader, "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: amountPaise,
          currency: "INR",
          receipt: genId("rcpt"),
          notes: { messId: mess.id, studentId: user.id, meal, orderMode }
        })
      });
      if (!rzpRes.ok) {
        return Response.json({ error: `Razorpay order creation failed (HTTP ${rzpRes.status}).` }, { status: 502 });
      }
      const order = await rzpRes.json();
      const payId = genId("pay");
      await db.sql`
        INSERT INTO payments (id, student_id, mess_id, amount_paise, currency, provider, provider_order_id, status)
        VALUES (${payId}, ${user.id}, ${mess.id}, ${amountPaise}, 'INR', 'razorpay', ${String(order.id)}, 'created')
      `;
      return Response.json({
        configured: true,
        paymentId: payId,
        orderId: order.id,
        amount,
        amountPaise,
        currency: "INR",
        keyId
      });
    }

    // POST /api/payments/verify (HMAC-SHA256 verification + booking mark paid)
    if (sub === "verify" && req.method === "POST") {
      if (!configured) return Response.json({ error: "Payment gateway not configured." }, { status: 503 });
      const body = await req.json().catch(() => ({}));
      const orderId = String(body.razorpay_order_id || "");
      const paymentId = String(body.razorpay_payment_id || "");
      const signature = String(body.razorpay_signature || "");
      const bookingId = String(body.bookingId || "");
      if (!orderId || !paymentId || !signature) {
        return Response.json({ error: "Incomplete payment verification payload." }, { status: 400 });
      }

      const expected = createHmac("sha256", keySecret).update(`${orderId}|${paymentId}`).digest("hex");
      const a = Buffer.from(expected, "utf8");
      const b = Buffer.from(signature, "utf8");
      if (a.length !== b.length || !timingSafeEqual(a, b)) {
        await db.sql`UPDATE payments SET status = 'failed', updated_at = NOW() WHERE provider_order_id = ${orderId} AND student_id = ${user.id}`;
        return Response.json({ error: "Invalid payment signature." }, { status: 400 });
      }

      const updPay = await db.sql`
        UPDATE payments SET status = 'paid', provider_payment_id = ${paymentId}, booking_id = ${bookingId || null}, updated_at = NOW()
        WHERE provider_order_id = ${orderId} AND student_id = ${user.id}
        RETURNING *
      `;
      if (!updPay.length) return Response.json({ error: "Payment order not found." }, { status: 404 });

      let booking = null;
      if (bookingId) {
        const updBk = await db.sql`
          UPDATE bookings SET payment_method = 'online', payment_status = 'paid', payment_ref = ${paymentId}
          WHERE id = ${bookingId} AND student_id = ${user.id}
          RETURNING *
        `;
        if (updBk.length) booking = rowToBooking(updBk[0] as Record<string, any>);
      }
      return Response.json({ ok: true, paymentStatus: "paid", paymentRef: paymentId, booking });
    }

    return Response.json({ error: "Payment route not found." }, { status: 404 });
  } catch (err) {
    console.error("Payments API error:", err);
    return Response.json({ error: err instanceof Error ? err.message : "Payment error." }, { status: 500 });
  }
};

export const config: Config = {
  path: "/api/payments/*"
};
