// ==========================================================================
// NUTRISPOT - SHARED POSTGRES & SESSION AUTH HELPERS (Server-side only)
// Uses Netlify Database (@netlify/database) + salted scrypt password hashes
// + SHA-256 hashed opaque session tokens stored in Postgres + HttpOnly cookie.
// ==========================================================================

import { getDatabase } from "@netlify/database";
import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "ns_session";
const SESSION_DAYS = 30;

let _db: ReturnType<typeof getDatabase> | null = null;
export function getDB() {
  if (!_db) _db = getDatabase();
  return _db;
}

// --- Password Hashing (salted scrypt — never plaintext!) ---
export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string | null | undefined): boolean {
  if (!stored || !stored.includes(":")) return false;
  const [salt, hexHash] = stored.split(":");
  if (!salt || !hexHash) return false;
  const derived = scryptSync(password, salt, 64);
  const expected = Buffer.from(hexHash, "hex");
  if (derived.length !== expected.length) return false;
  return timingSafeEqual(derived, expected);
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function genId(prefix: string): string {
  return `${prefix}-${randomBytes(6).toString("hex")}`;
}

// --- CSRF Origin Check ---
export function checkOrigin(req: Request): boolean {
  if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") return true;
  const origin = req.headers.get("origin");
  if (!origin) return true; // Non-browser clients / same-origin curl
  try {
    const reqUrl = new URL(req.url);
    const origUrl = new URL(origin);
    return origUrl.host === reqUrl.host;
  } catch {
    return false;
  }
}

// --- Cookie Helpers ---
function parseCookie(req: Request, name: string): string | null {
  const header = req.headers.get("cookie") || "";
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    const k = part.slice(0, eq).trim();
    if (k === name) return decodeURIComponent(part.slice(eq + 1).trim());
  }
  return null;
}

function isHttps(req: Request): boolean {
  const proto = req.headers.get("x-forwarded-proto") || "";
  if (proto) return proto.split(",")[0].trim() === "https";
  return req.url.startsWith("https://");
}

export function makeSessionCookie(req: Request, token: string, maxAgeSec = SESSION_DAYS * 86400): string {
  const secure = isHttps(req) ? "; Secure" : "";
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}${secure}`;
}

export function clearSessionCookie(req: Request): string {
  return makeSessionCookie(req, "", 0);
}

// --- Public User Shape (NEVER returns password_hash!) ---
export interface SessionUser {
  id: string;
  email: string;
  role: "student" | "owner" | "ngo" | "admin";
  name: string;
  phone: string;
  college: string;
  hostel: string;
  orgName: string;
  messId: string | null;
  ngoId: string | null;
  subscribedMessId: string | null;
  budgetTarget: number;
  favorites: string[];
  recent: string[];
  isDemo: boolean;
  emailVerified: boolean;
}

export function rowToUser(r: Record<string, any>): SessionUser {
  return {
    id: r.id,
    email: r.email,
    role: r.role,
    name: r.name,
    phone: r.phone || "",
    college: r.college || "",
    hostel: r.hostel || "",
    orgName: r.org_name || "",
    messId: r.mess_id || null,
    ngoId: r.ngo_id || null,
    subscribedMessId: r.subscribed_mess_id || "mess-01",
    budgetTarget: Number(r.budget_target ?? 3500),
    favorites: Array.isArray(r.favorites) ? r.favorites : [],
    recent: Array.isArray(r.recent_messes) ? r.recent_messes : [],
    isDemo: Boolean(r.is_demo),
    emailVerified: Boolean(r.email_verified)
  };
}

export async function createSessionForUser(req: Request, userId: string): Promise<string> {
  const db = getDB();
  const token = randomBytes(32).toString("base64url");
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400 * 1000).toISOString();
  await db.sql`
    INSERT INTO sessions (token_hash, user_id, expires_at)
    VALUES (${tokenHash}, ${userId}, ${expiresAt})
  `;
  return makeSessionCookie(req, token);
}

export async function getSessionUser(req: Request): Promise<SessionUser | null> {
  const token = parseCookie(req, SESSION_COOKIE);
  if (!token) return null;
  const db = getDB();
  const tokenHash = hashToken(token);
  const rows = await db.sql`
    SELECT u.*
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ${tokenHash} AND s.expires_at > NOW()
    LIMIT 1
  `;
  if (!rows.length) return null;
  return rowToUser(rows[0] as Record<string, any>);
}

export async function destroySession(req: Request): Promise<string> {
  const token = parseCookie(req, SESSION_COOKIE);
  if (token) {
    const db = getDB();
    await db.sql`DELETE FROM sessions WHERE token_hash = ${hashToken(token)}`;
  }
  return clearSessionCookie(req);
}

// --- Row Mappers (snake_case Postgres -> camelCase frontend objects) ---
export function rowToReview(r: Record<string, any>) {
  return {
    id: r.id,
    messId: r.mess_id,
    studentId: r.student_id,
    studentName: r.student_name,
    date: r.review_date,
    taste: Number(r.taste),
    quantity: Number(r.quantity),
    hygiene: Number(r.hygiene),
    service: Number(r.service),
    value: Number(r.value),
    rating: Number(r.rating),
    comment: r.comment,
    ownerReply: r.owner_reply || ""
  };
}

export function rowToMess(r: Record<string, any>, reviews: Record<string, any>[] = []) {
  return {
    id: r.id,
    isDemo: Boolean(r.is_demo),
    ownerId: r.owner_id,
    ownerName: r.owner_name || "",
    name: r.name,
    tagline: r.tagline || "",
    category: r.category || "both",
    serviceModes: Array.isArray(r.service_modes) ? r.service_modes : ["dine-in", "takeaway"],
    deliveryFee: Number(r.delivery_fee ?? 0),
    deliveryTimeMin: Number(r.delivery_time_min ?? 0),
    takeawayPrepMin: Number(r.takeaway_prep_min ?? 10),
    rating: Number(r.rating ?? 0),
    reviewCount: Number(r.review_count ?? 0),
    hygieneRating: Number(r.hygiene_rating ?? 0),
    distanceKm: Number(r.distance_km ?? 0.5),
    address: r.address || "",
    landmark: r.landmark || "",
    collegeArea: r.college_area || "coep",
    mapCoords: r.map_coords || "",
    contactPhone: r.contact_phone || "",
    description: r.description || "",
    coverImage: r.cover_image || "",
    facilities: Array.isArray(r.facilities) ? r.facilities : [],
    dietTags: Array.isArray(r.diet_tags) ? r.diet_tags : [],
    fssaiNumber: r.fssai_number || "",
    fssaiStatus: r.fssai_status || "owner-provided",
    fssaiCheckedAt: r.fssai_checked_at || null,
    kitchenPhotos: Array.isArray(r.kitchen_photos) ? r.kitchen_photos : [],
    timings: r.timings || {},
    waiting: r.waiting || {},
    attendanceCutoff: r.attendance_cutoff || {},
    pauseRules: r.pause_rules || {},
    pricing: r.pricing || {},
    offers: Array.isArray(r.offers) ? r.offers : [],
    profileVisits: Number(r.profile_visits ?? 0),
    mealPhotos: r.meal_photos || {},
    menu: r.menu || { breakfast: [], lunch: [], snacks: [], dinner: [] },
    yesterdayMenu: r.yesterday_menu || { breakfast: [], lunch: [], snacks: [], dinner: [] },
    menuLastUpdated: r.menu_last_updated ? new Date(r.menu_last_updated).toISOString() : new Date().toISOString(),
    reviews
  };
}

export function rowToNGO(r: Record<string, any>) {
  return {
    id: r.id,
    isDemo: Boolean(r.is_demo),
    orgName: r.org_name,
    regNumber: r.reg_number,
    contactPerson: r.contact_person || "",
    phone: r.phone || "",
    email: r.email || "",
    address: r.address || "",
    serviceArea: r.service_area || "",
    status: r.status
  };
}

export function rowToSurplus(r: Record<string, any>) {
  return {
    id: r.id,
    isDemo: Boolean(r.is_demo),
    messId: r.mess_id,
    messName: r.mess_name,
    foodItems: r.food_items,
    quantity: Number(r.quantity),
    unit: r.unit,
    servingsEstimate: Number(r.servings_estimate ?? 0),
    vegType: r.veg_type,
    cookedAt: r.cooked_at || "",
    safeTillISO: r.safe_till_iso ? new Date(r.safe_till_iso).toISOString() : "",
    pickupAddress: r.pickup_address || "",
    photo: r.photo || "",
    safetyConfirmed: Boolean(r.safety_confirmed),
    status: r.status,
    claimedByNgoId: r.claimed_by_ngo_id || null,
    claimedByNgoName: r.claimed_by_ngo_name || null,
    pickupConditionNote: r.pickup_condition_note || "",
    createdAt: r.created_at ? new Date(r.created_at).toISOString() : ""
  };
}

export function rowToBooking(r: Record<string, any>) {
  return {
    id: r.id,
    passCode: r.pass_code,
    messId: r.mess_id,
    messName: r.mess_name,
    studentId: r.student_id,
    studentName: r.student_name,
    studentPhone: r.student_phone || "",
    planType: r.plan_type || "Single Meal",
    mealType: r.meal_type,
    orderMode: r.order_mode || "dine-in",
    deliveryAddress: r.delivery_address || "",
    date: r.meal_date,
    amount: Number(r.amount),
    status: r.status,
    qrUsed: Boolean(r.qr_used),
    paymentMethod: r.payment_method || "pay_at_mess",
    paymentStatus: r.payment_status || "pending",
    paymentRef: r.payment_ref || null,
    createdAt: r.created_at ? new Date(r.created_at).toISOString() : ""
  };
}

export function rowToIntake(r: Record<string, any>) {
  return {
    id: r.id,
    studentId: r.student_id,
    date: r.log_date,
    meal: r.meal,
    messId: r.mess_id || null,
    messName: r.mess_name || "",
    itemId: r.item_id || "",
    itemName: r.item_name,
    servingWeight: Number(r.serving_weight),
    unit: r.unit,
    indbCode: r.indb_code || null,
    mlDensity: r.ml_density != null ? Number(r.ml_density) : null,
    gramsPerPiece: r.grams_per_piece != null ? Number(r.grams_per_piece) : null,
    nutritionSource: r.nutrition_source || "missing",
    aiPer100g: r.ai_per_100g || null,
    aiIngredients: Array.isArray(r.ai_ingredients) ? r.ai_ingredients : [],
    servings: Number(r.servings ?? 1),
    extraHelpings: Number(r.extra_helpings ?? 0),
    createdAt: r.created_at ? new Date(r.created_at).toISOString() : ""
  };
}

export async function expireOldSurplus() {
  const db = getDB();
  await db.sql`
    UPDATE surplus_listings
    SET status = 'expired'
    WHERE status IN ('available', 'claimed') AND safe_till_iso < NOW()
  `;
}

export async function computeImpactStats(messId: string | null = null) {
  const db = getDB();
  const rows = messId
    ? await db.sql`SELECT unit, quantity, servings_estimate FROM surplus_listings WHERE status = 'collected' AND mess_id = ${messId}`
    : await db.sql`SELECT unit, quantity, servings_estimate FROM surplus_listings WHERE status = 'collected'`;
  let kg = 0, servings = 0;
  for (const r of rows as Record<string, any>[]) {
    kg += r.unit === "kg" ? Number(r.quantity || 0) : Number(r.quantity || 0) * 0.35;
    servings += Number(r.servings_estimate || r.quantity || 0);
  }
  return { kg: Math.round(kg * 10) / 10, servings: Math.round(servings), count: rows.length };
}

// --- Capability Checks (never exposes secret values!) ---
export function getCapabilities() {
  return {
    mediaStorage: "netlify-blobs",
    emailConfigured: Boolean(Netlify.env.get("RESEND_API_KEY") && Netlify.env.get("MAIL_FROM")),
    paymentConfigured: Boolean(Netlify.env.get("RAZORPAY_KEY_ID") && Netlify.env.get("RAZORPAY_KEY_SECRET")),
    pushConfigured: Boolean(Netlify.env.get("VAPID_PUBLIC_KEY") && Netlify.env.get("VAPID_PRIVATE_KEY"))
  };
}

// --- Optional Transactional Email via Resend (only when env vars set) ---
export async function sendEmailIfConfigured(params: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<{ configured: boolean; sent: boolean; error?: string }> {
  const apiKey = Netlify.env.get("RESEND_API_KEY");
  const from = Netlify.env.get("MAIL_FROM");
  if (!apiKey || !from) {
    return { configured: false, sent: false };
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        from,
        to: [params.to],
        subject: params.subject,
        html: params.html,
        text: params.text
      })
    });
    if (!res.ok) {
      return { configured: true, sent: false, error: `Email provider HTTP ${res.status}` };
    }
    return { configured: true, sent: true };
  } catch (err) {
    return { configured: true, sent: false, error: err instanceof Error ? err.message : "Email send failed" };
  }
}
