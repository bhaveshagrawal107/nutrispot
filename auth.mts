// ==========================================================================
// NUTRISPOT - AUTH API (Real scrypt auth + Email Verify + Password Reset)
// Routes:
//   GET  /api/auth/me
//   POST /api/auth/login
//   POST /api/auth/register
//   POST /api/auth/demo             (ONLY flagged is_demo=TRUE sample accounts)
//   POST /api/auth/logout
//   POST /api/auth/request-verify   (authenticated user -> emails verify token)
//   POST /api/auth/verify-email     (consumes single-use hashed token)
//   POST /api/auth/request-reset    (emails reset link if Resend configured)
//   POST /api/auth/reset-password   (consumes token, updates scrypt hash, revokes sessions)
// ==========================================================================

import type { Config, Context } from "@netlify/functions";
import { randomBytes } from "node:crypto";
import {
  checkOrigin,
  createSessionForUser,
  destroySession,
  genId,
  getDB,
  getSessionUser,
  hashPassword,
  hashToken,
  rowToUser,
  sendEmailIfConfigured,
  verifyPassword
} from "./_shared/db.mts";

const DEMO_EMAIL_BY_ROLE: Record<string, string> = {
  student: "aditya@demo.edu",
  owner: "joshi@demo.mess",
  ngo: "seva.foodbank@demo.org",
  admin: "admin@nutrispot.demo"
};

async function createAuthToken(userId: string, purpose: "password_reset" | "email_verify", ttlMinutes: number) {
  const db = getDB();
  const rawToken = randomBytes(24).toString("base64url");
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + ttlMinutes * 60000).toISOString();
  await db.sql`
    INSERT INTO auth_tokens (token_hash, user_id, purpose, expires_at)
    VALUES (${tokenHash}, ${userId}, ${purpose}, ${expiresAt})
  `;
  return rawToken;
}

export default async (req: Request, _ctx: Context) => {
  if (!checkOrigin(req)) {
    return Response.json({ error: "Forbidden cross-origin request." }, { status: 403 });
  }

  const url = new URL(req.url);
  const sub = url.pathname.replace(/^\/api\/auth\/?/, "").replace(/\/$/, "");
  const db = getDB();

  try {
    // GET /api/auth/me
    if (sub === "me" && req.method === "GET") {
      const user = await getSessionUser(req);
      return Response.json({ user });
    }

    // POST /api/auth/logout
    if (sub === "logout" && req.method === "POST") {
      const cookie = await destroySession(req);
      return Response.json({ ok: true }, { headers: { "Set-Cookie": cookie } });
    }

    // POST /api/auth/demo (instant sign-in for DEMO accounts ONLY)
    if (sub === "demo" && req.method === "POST") {
      const body = await req.json().catch(() => ({}));
      const role = String(body.role || "student");
      const demoEmail = DEMO_EMAIL_BY_ROLE[role];
      if (!demoEmail) return Response.json({ error: "Invalid demo role." }, { status: 400 });
      const rows = await db.sql`SELECT * FROM users WHERE email = ${demoEmail} AND is_demo = TRUE LIMIT 1`;
      if (!rows.length) return Response.json({ error: "Demo account not seeded yet." }, { status: 404 });
      const user = rowToUser(rows[0] as Record<string, any>);
      const cookie = await createSessionForUser(req, user.id);
      return Response.json({ user }, { headers: { "Set-Cookie": cookie } });
    }

    // POST /api/auth/login
    if (sub === "login" && req.method === "POST") {
      const body = await req.json().catch(() => ({}));
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      const role = String(body.role || "");
      if (!email || !password) return Response.json({ error: "Email and password are required." }, { status: 400 });

      const rows = await db.sql`SELECT * FROM users WHERE LOWER(email) = ${email} LIMIT 1`;
      if (!rows.length) return Response.json({ error: "Invalid email or password." }, { status: 401 });
      const rec = rows[0] as Record<string, any>;
      if (role && rec.role !== role) {
        return Response.json({ error: `This email is registered as ${rec.role}, not ${role}.` }, { status: 401 });
      }
      if (rec.is_demo) {
        return Response.json(
          { error: "Demo account has no password. Use the Instant Demo Sign-In button or create your own account." },
          { status: 401 }
        );
      }
      if (!verifyPassword(password, rec.password_hash)) {
        return Response.json({ error: "Invalid email or password." }, { status: 401 });
      }
      const user = rowToUser(rec);
      const cookie = await createSessionForUser(req, user.id);
      return Response.json({ user }, { headers: { "Set-Cookie": cookie } });
    }

    // POST /api/auth/register
    if (sub === "register" && req.method === "POST") {
      const body = await req.json().catch(() => ({}));
      const role = String(body.role || "student");
      if (!["student", "owner", "ngo"].includes(role)) {
        return Response.json({ error: "Only student, owner, or ngo accounts can self-register." }, { status: 400 });
      }
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      const name = String(body.name || body.contactPerson || "").trim();
      const phone = String(body.phone || "").trim();
      if (!email || !email.includes("@")) return Response.json({ error: "Please provide a valid email address." }, { status: 400 });
      if (password.length < 6) return Response.json({ error: "Password must be at least 6 characters." }, { status: 400 });
      if (!name) return Response.json({ error: "Full name is required." }, { status: 400 });

      const existing = await db.sql`SELECT id FROM users WHERE LOWER(email) = ${email} LIMIT 1`;
      if (existing.length) return Response.json({ error: "An account with this email already exists." }, { status: 409 });

      const passwordHash = hashPassword(password);
      const userId = genId(role);
      const client = await db.pool.connect();

      let user;
      try {
        await client.query("BEGIN");
        let messId: string | null = null;
        let ngoId: string | null = null;
        let orgName = "";

        if (role === "owner") {
          messId = genId("mess");
          const messName = String(body.messName || `${name}'s Mess`).trim();
          const addr = String(body.address || "").trim();
          const loc = String(body.location || "").trim();
          const desc = String(body.description || "Fresh meals served daily.").trim();
          const fssai = String(body.fssaiNumber || "").trim();
          const serviceModes = Array.isArray(body.serviceModes) && body.serviceModes.length
            ? body.serviceModes.filter((m: unknown) => ["dine-in", "takeaway", "delivery"].includes(String(m)))
            : ["dine-in", "takeaway"];
          const timings = {
            open: "07:30", close: "22:30",
            breakfast: { start: "07:30", end: "10:00" },
            lunch: { start: "12:00", end: "15:00" },
            snacks: { start: "16:30", end: "18:30" },
            dinner: { start: "19:30", end: "22:30" },
            weeklyHoliday: "None", tempClosed: false, tempCloseReason: ""
          };
          const waiting = { mode: "quick", minutes: 0, queueCount: 0, avgMinPerPerson: 1.5, updatedAt: new Date().toISOString() };
          const cutoff = { breakfast: "21:00", lunch: "10:30", snacks: "15:00", dinner: "17:30" };
          const pauseRules = { allowed: true, deadlineHoursBefore: 4, benefit: "extra-days", note: "Pause before deadline." };
          const pricing = { perPlate: 70, breakfast: 40, lunch: 70, dinner: 70, weekly: 750, monthly: 3000 };

          await client.query(
            `INSERT INTO messes (
              id, owner_id, owner_name, is_demo, name, tagline, category, service_modes,
              delivery_fee, delivery_time_min, takeaway_prep_min, address, landmark, contact_phone,
              description, cover_image, facilities, fssai_number, fssai_status, timings, waiting,
              attendance_cutoff, pause_rules, pricing, meal_photos, menu, yesterday_menu
            ) VALUES ($1,$2,$3,FALSE,$4,$5,'both',$6::jsonb,$7,$8,$9,$10,$11,$12,$13,$14,$15::jsonb,$16,'owner-provided',$17::jsonb,$18::jsonb,$19::jsonb,$20::jsonb,$21::jsonb,$22::jsonb,$23::jsonb,$23::jsonb)`,
            [
              messId, userId, name, messName, desc.slice(0, 60),
              JSON.stringify(serviceModes),
              serviceModes.includes("delivery") ? 15 : 0,
              serviceModes.includes("delivery") ? 30 : 0,
              serviceModes.includes("takeaway") ? 10 : 0,
              [addr, loc].filter(Boolean).join(", "), loc, phone, desc,
              "https://images.unsplash.com/photo-1546833999-b9f581a1996d?auto=format&fit=crop&w=480&q=65",
              JSON.stringify(["RO Water", "Daily Menu"]),
              fssai, JSON.stringify(timings), JSON.stringify(waiting), JSON.stringify(cutoff),
              JSON.stringify(pauseRules), JSON.stringify(pricing),
              JSON.stringify({ breakfast: null, lunch: null, snacks: null, dinner: null }),
              JSON.stringify({ breakfast: [], lunch: [], snacks: [], dinner: [] })
            ]
          );
        }

        if (role === "ngo") {
          ngoId = genId("ngo");
          orgName = String(body.orgName || "").trim();
          const regNumber = String(body.regNumber || "").trim();
          if (!orgName || !regNumber) {
            await client.query("ROLLBACK");
            return Response.json({ error: "Organisation name and registration number are required." }, { status: 400 });
          }
          await client.query(
            `INSERT INTO ngos (id, owner_user_id, is_demo, org_name, reg_number, contact_person, phone, email, address, service_area, status)
             VALUES ($1,$2,FALSE,$3,$4,$5,$6,$7,$8,$9,'pending')`,
            [ngoId, userId, orgName, regNumber, name, phone, email, String(body.address || "").trim(), String(body.serviceArea || "").trim()]
          );
        }

        const inserted = await client.query(
          `INSERT INTO users (
            id, email, password_hash, role, name, phone, college, hostel, org_name, mess_id, ngo_id, subscribed_mess_id, is_demo, email_verified
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,FALSE,FALSE)
          RETURNING *`,
          [
            userId, email, passwordHash, role, name, phone,
            String(body.college || "").trim(), String(body.hostel || "").trim(),
            orgName, messId, ngoId, role === "student" ? "mess-01" : null
          ]
        );
        await client.query("COMMIT");
        user = rowToUser(inserted.rows[0]);
      } catch (e) {
        await client.query("ROLLBACK");
        throw e;
      } finally {
        client.release();
      }

      // Send verification email if RESEND_API_KEY + MAIL_FROM are configured (never leaks raw token!)
      const rawVerify = await createAuthToken(user.id, "email_verify", 24 * 60);
      const verifyUrl = `${url.origin}/index.html?verify_token=${encodeURIComponent(rawVerify)}`;
      const emailRes = await sendEmailIfConfigured({
        to: user.email,
        subject: "Verify your NutriSpot email",
        text: `Welcome to NutriSpot! Verify your email within 24 hours: ${verifyUrl}`,
        html: `<p>Welcome to <strong>NutriSpot</strong>!</p><p><a href="${verifyUrl}">Verify your email address</a> (link expires in 24 hours).</p>`
      });

      const cookie = await createSessionForUser(req, user.id);
      return Response.json(
        { user, emailConfigured: emailRes.configured, emailVerificationSent: emailRes.sent },
        { status: 201, headers: { "Set-Cookie": cookie } }
      );
    }

    // POST /api/auth/request-verify (authenticated user)
    if (sub === "request-verify" && req.method === "POST") {
      const user = await getSessionUser(req);
      if (!user) return Response.json({ error: "Please log in first." }, { status: 401 });
      if (user.emailVerified) return Response.json({ ok: true, alreadyVerified: true });
      const rawVerify = await createAuthToken(user.id, "email_verify", 24 * 60);
      const verifyUrl = `${url.origin}/index.html?verify_token=${encodeURIComponent(rawVerify)}`;
      const emailRes = await sendEmailIfConfigured({
        to: user.email,
        subject: "Verify your NutriSpot email",
        text: `Verify your NutriSpot email within 24 hours: ${verifyUrl}`,
        html: `<p>Click to verify your <strong>NutriSpot</strong> email (expires in 24 hours):</p><p><a href="${verifyUrl}">${verifyUrl}</a></p>`
      });
      if (!emailRes.configured) {
        return Response.json({
          configured: false,
          sent: false,
          message: "Verification token saved in Postgres, but email delivery needs RESEND_API_KEY and MAIL_FROM env vars in Netlify."
        });
      }
      return Response.json({ configured: true, sent: emailRes.sent, message: emailRes.sent ? "Verification email sent!" : (emailRes.error || "Could not send email.") });
    }

    // POST /api/auth/verify-email
    if (sub === "verify-email" && req.method === "POST") {
      const body = await req.json().catch(() => ({}));
      const raw = String(body.token || "").trim();
      if (!raw) return Response.json({ error: "Missing verification token." }, { status: 400 });
      const tokenHash = hashToken(raw);
      const client = await db.pool.connect();
      try {
        await client.query("BEGIN");
        const r = await client.query(
          `SELECT * FROM auth_tokens WHERE token_hash = $1 AND purpose = 'email_verify' AND used_at IS NULL AND expires_at > NOW() FOR UPDATE`,
          [tokenHash]
        );
        if (!r.rows.length) {
          await client.query("ROLLBACK");
          return Response.json({ error: "Verification link is invalid or expired." }, { status: 400 });
        }
        const userId = r.rows[0].user_id;
        await client.query(`UPDATE users SET email_verified = TRUE WHERE id = $1`, [userId]);
        await client.query(`UPDATE auth_tokens SET used_at = NOW() WHERE token_hash = $1`, [tokenHash]);
        await client.query("COMMIT");
        return Response.json({ ok: true, message: "Email verified successfully!" });
      } catch (e) {
        await client.query("ROLLBACK");
        throw e;
      } finally {
        client.release();
      }
    }

    // POST /api/auth/request-reset (never leaks raw token or whether an email exists!)
    if (sub === "request-reset" && req.method === "POST") {
      const body = await req.json().catch(() => ({}));
      const email = String(body.email || "").trim().toLowerCase();
      if (!email || !email.includes("@")) return Response.json({ error: "Enter a valid email address." }, { status: 400 });

      const rows = await db.sql`SELECT id, email, is_demo FROM users WHERE LOWER(email) = ${email} LIMIT 1`;
      const configured = Boolean(Netlify.env.get("RESEND_API_KEY") && Netlify.env.get("MAIL_FROM"));
      if (!configured) {
        return Response.json({
          configured: false,
          sent: false,
          message: "Password reset token API is active, but email delivery requires RESEND_API_KEY and MAIL_FROM env vars in Netlify."
        });
      }
      if (rows.length && !(rows[0] as any).is_demo) {
        const rawReset = await createAuthToken((rows[0] as any).id, "password_reset", 30);
        const resetUrl = `${url.origin}/index.html?reset_token=${encodeURIComponent(rawReset)}`;
        await sendEmailIfConfigured({
          to: (rows[0] as any).email,
          subject: "Reset your NutriSpot password",
          text: `Reset your NutriSpot password within 30 minutes: ${resetUrl}`,
          html: `<p>Click to reset your <strong>NutriSpot</strong> password (expires in 30 minutes):</p><p><a href="${resetUrl}">${resetUrl}</a></p>`
        });
      }
      return Response.json({
        configured: true,
        sent: true,
        message: "If a registered account matches that email, a reset link has been sent."
      });
    }

    // POST /api/auth/reset-password
    if (sub === "reset-password" && req.method === "POST") {
      const body = await req.json().catch(() => ({}));
      const raw = String(body.token || "").trim();
      const newPassword = String(body.newPassword || "");
      if (!raw) return Response.json({ error: "Missing reset token." }, { status: 400 });
      if (newPassword.length < 6) return Response.json({ error: "New password must be at least 6 characters." }, { status: 400 });
      const tokenHash = hashToken(raw);
      const passwordHash = hashPassword(newPassword);
      const client = await db.pool.connect();
      try {
        await client.query("BEGIN");
        const r = await client.query(
          `SELECT * FROM auth_tokens WHERE token_hash = $1 AND purpose = 'password_reset' AND used_at IS NULL AND expires_at > NOW() FOR UPDATE`,
          [tokenHash]
        );
        if (!r.rows.length) {
          await client.query("ROLLBACK");
          return Response.json({ error: "Reset link is invalid or expired." }, { status: 400 });
        }
        const userId = r.rows[0].user_id;
        await client.query(`UPDATE users SET password_hash = $1 WHERE id = $2`, [passwordHash, userId]);
        await client.query(`UPDATE auth_tokens SET used_at = NOW() WHERE token_hash = $1`, [tokenHash]);
        // Revoke old sessions after password reset!
        await client.query(`DELETE FROM sessions WHERE user_id = $1`, [userId]);
        await client.query("COMMIT");
        return Response.json({ ok: true, message: "Password updated! You can now log in with your new password." });
      } catch (e) {
        await client.query("ROLLBACK");
        throw e;
      } finally {
        client.release();
      }
    }

    return Response.json({ error: "Auth route not found." }, { status: 404 });
  } catch (err) {
    console.error("Auth error:", err);
    return Response.json({ error: err instanceof Error ? err.message : "Authentication server error." }, { status: 500 });
  }
};

export const config: Config = {
  path: "/api/auth/*"
};
