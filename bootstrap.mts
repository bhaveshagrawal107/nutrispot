// ==========================================================================
// NUTRISPOT - BOOTSTRAP HYDRATION ENDPOINT (GET /api/bootstrap)
// Returns public catalog + strictly role/owner-scoped private records.
// Unauthenticated guests never receive private student intake, expenses, or bookings!
// ==========================================================================

import type { Config, Context } from "@netlify/functions";
import {
  computeImpactStats,
  expireOldSurplus,
  getCapabilities,
  getDB,
  getSessionUser,
  rowToBooking,
  rowToIntake,
  rowToMess,
  rowToNGO,
  rowToReview,
  rowToSurplus
} from "./_shared/db.mts";

export default async (req: Request, _ctx: Context) => {
  if (req.method !== "GET") {
    return Response.json({ error: "Use GET." }, { status: 405 });
  }

  try {
    const db = getDB();
    await expireOldSurplus();
    const user = await getSessionUser(req);

    const [messRows, reviewRows, ngoRows, pollRows, notifRows, impactStats] = await Promise.all([
      db.sql`SELECT * FROM messes ORDER BY is_demo ASC, created_at ASC`,
      db.sql`SELECT * FROM reviews ORDER BY created_at DESC`,
      db.sql`SELECT * FROM ngos ORDER BY is_demo ASC, created_at ASC`,
      db.sql`SELECT * FROM polls ORDER BY created_at DESC`,
      db.sql`SELECT * FROM notifications ORDER BY created_at DESC LIMIT 25`,
      computeImpactStats(null)
    ]);

    const reviewsByMess: Record<string, any[]> = {};
    for (const r of reviewRows as Record<string, any>[]) {
      if (!reviewsByMess[r.mess_id]) reviewsByMess[r.mess_id] = [];
      reviewsByMess[r.mess_id].push(rowToReview(r));
    }

    const messes = (messRows as Record<string, any>[]).map((m) => rowToMess(m, reviewsByMess[m.id] || []));

    // NGO visibility: guests/public see approved + demo NGOs (without exposing private non-approved applicant details)
    const allNgos = (ngoRows as Record<string, any>[]).map(rowToNGO);
    const ngos = user && user.role === "admin"
      ? allNgos
      : allNgos.filter((n) => n.status === "approved" || n.isDemo || (user && user.ngoId === n.id));

    const polls = (pollRows as Record<string, any>[]).map((p) => ({
      id: p.id,
      messId: p.mess_id,
      title: p.title,
      options: Array.isArray(p.options) ? p.options : [],
      voters: Array.isArray(p.voters) ? p.voters : [],
      createdAt: p.created_at
    }));

    const notifications = (notifRows as Record<string, any>[]).map((n) => ({
      id: n.id,
      messId: n.mess_id,
      title: n.title,
      body: n.body,
      read: Boolean(n.read),
      time: n.created_at ? new Date(n.created_at).toISOString() : ""
    }));

    // Role-scoped private/protected tables
    let bookings: any[] = [];
    let surplus: any[] = [];
    let attendance: any[] = [];
    let wasteLogs: any[] = [];
    let pauses: any[] = [];
    let expenses: any[] = [];
    let intake: any[] = [];

    if (user) {
      if (user.role === "admin") {
        const [bR, sR, aR, wR, pR] = await Promise.all([
          db.sql`SELECT * FROM bookings ORDER BY created_at DESC LIMIT 200`,
          db.sql`SELECT * FROM surplus_listings ORDER BY created_at DESC LIMIT 100`,
          db.sql`SELECT * FROM attendance ORDER BY updated_at DESC LIMIT 200`,
          db.sql`SELECT * FROM waste_logs ORDER BY log_date DESC LIMIT 200`,
          db.sql`SELECT * FROM pauses ORDER BY created_at DESC LIMIT 100`
        ]);
        bookings = (bR as Record<string, any>[]).map(rowToBooking);
        surplus = (sR as Record<string, any>[]).map(rowToSurplus);
        attendance = (aR as Record<string, any>[]).map((a) => ({ id: a.id, messId: a.mess_id, studentId: a.student_id, studentName: a.student_name, date: a.meal_date, meal: a.meal, choice: a.choice, updatedAt: a.updated_at }));
        wasteLogs = (wR as Record<string, any>[]).map((w) => ({ id: w.id, messId: w.mess_id, date: w.log_date, meal: w.meal, cookedKg: Number(w.cooked_kg), eatenKg: Number(w.eaten_kg), donatedKg: Number(w.donated_kg), thrownKg: Number(w.thrown_kg), topLeftoverDish: w.top_leftover_dish }));
        pauses = (pR as Record<string, any>[]).map((p) => ({ id: p.id, messId: p.mess_id, studentId: p.student_id, studentName: p.student_name, fromDate: p.from_date, toDate: p.to_date, days: Number(p.days), benefit: p.benefit, status: p.status }));
      } else if (user.role === "student") {
        const [bR, aR, pR, eR, iR] = await Promise.all([
          db.sql`SELECT * FROM bookings WHERE student_id = ${user.id} ORDER BY created_at DESC`,
          db.sql`SELECT * FROM attendance WHERE student_id = ${user.id} ORDER BY updated_at DESC`,
          db.sql`SELECT * FROM pauses WHERE student_id = ${user.id} ORDER BY created_at DESC`,
          db.sql`SELECT * FROM expenses WHERE student_id = ${user.id} ORDER BY created_at DESC`,
          db.sql`SELECT * FROM student_intake_logs WHERE student_id = ${user.id} ORDER BY log_date DESC, created_at DESC`
        ]);
        bookings = (bR as Record<string, any>[]).map(rowToBooking);
        attendance = (aR as Record<string, any>[]).map((a) => ({ id: a.id, messId: a.mess_id, studentId: a.student_id, studentName: a.student_name, date: a.meal_date, meal: a.meal, choice: a.choice, updatedAt: a.updated_at }));
        pauses = (pR as Record<string, any>[]).map((p) => ({ id: p.id, messId: p.mess_id, studentId: p.student_id, studentName: p.student_name, fromDate: p.from_date, toDate: p.to_date, days: Number(p.days), benefit: p.benefit, status: p.status }));
        expenses = (eR as Record<string, any>[]).map((e) => ({ id: e.id, date: e.expense_date, messName: e.mess_name, meal: e.meal, amount: Number(e.amount), note: e.note || "" }));
        intake = (iR as Record<string, any>[]).map(rowToIntake);
      } else if (user.role === "owner" && user.messId) {
        const [bR, sR, aR, wR, pR] = await Promise.all([
          db.sql`SELECT * FROM bookings WHERE mess_id = ${user.messId} ORDER BY created_at DESC`,
          db.sql`SELECT * FROM surplus_listings WHERE mess_id = ${user.messId} ORDER BY created_at DESC`,
          db.sql`SELECT * FROM attendance WHERE mess_id = ${user.messId} ORDER BY updated_at DESC`,
          db.sql`SELECT * FROM waste_logs WHERE mess_id = ${user.messId} ORDER BY log_date DESC`,
          db.sql`SELECT * FROM pauses WHERE mess_id = ${user.messId} ORDER BY created_at DESC`
        ]);
        bookings = (bR as Record<string, any>[]).map(rowToBooking);
        surplus = (sR as Record<string, any>[]).map(rowToSurplus);
        attendance = (aR as Record<string, any>[]).map((a) => ({ id: a.id, messId: a.mess_id, studentId: a.student_id, studentName: a.student_name, date: a.meal_date, meal: a.meal, choice: a.choice, updatedAt: a.updated_at }));
        wasteLogs = (wR as Record<string, any>[]).map((w) => ({ id: w.id, messId: w.mess_id, date: w.log_date, meal: w.meal, cookedKg: Number(w.cooked_kg), eatenKg: Number(w.eaten_kg), donatedKg: Number(w.donated_kg), thrownKg: Number(w.thrown_kg), topLeftoverDish: w.top_leftover_dish }));
        pauses = (pR as Record<string, any>[]).map((p) => ({ id: p.id, messId: p.mess_id, studentId: p.student_id, studentName: p.student_name, fromDate: p.from_date, toDate: p.to_date, days: Number(p.days), benefit: p.benefit, status: p.status }));
      } else if (user.role === "ngo" && user.ngoId) {
        const myNgo = allNgos.find((n) => n.id === user.ngoId);
        // Only Admin-approved NGOs receive surplus listings!
        if (myNgo && myNgo.status === "approved") {
          const sR = await db.sql`
            SELECT * FROM surplus_listings
            WHERE status = 'available' OR claimed_by_ngo_id = ${user.ngoId}
            ORDER BY created_at DESC
          `;
          surplus = (sR as Record<string, any>[]).map(rowToSurplus);
        }
      }
    }

    return Response.json({
      backend: "netlify-database",
      user,
      messes,
      ngos,
      surplus,
      bookings,
      attendance,
      wasteLogs,
      pauses,
      polls,
      expenses,
      budgetTarget: user ? user.budgetTarget : 3500,
      favorites: user ? user.favorites : [],
      recent: user ? user.recent : [],
      notifications,
      intake,
      impactStats,
      capabilities: getCapabilities()
    }, {
      headers: { "Cache-Control": "no-store" }
    });
  } catch (err) {
    console.error("Bootstrap error:", err);
    return Response.json(
      { error: err instanceof Error ? err.message : "Database error while loading NutriSpot." },
      { status: 500 }
    );
  }
};

export const config: Config = {
  path: "/api/bootstrap"
};
