// ==========================================================================
// NUTRISPOT - PROTECTED REST API FOR ALL DATABASE WRITES (/api/db/*)
// Enforces server-side authentication, role checks, CSRF origin check,
// parameterized SQL, atomic single-NGO surplus claim, and transactional
// single-use QR meal pass redemption.
// ==========================================================================

import type { Config, Context } from "@netlify/functions";
import {
  checkOrigin,
  expireOldSurplus,
  genId,
  getDB,
  getSessionUser,
  rowToBooking,
  rowToIntake,
  rowToMess,
  rowToNGO,
  rowToReview,
  rowToSurplus
} from "./_shared/db.mts";
import { dispatchPushToUsers } from "./_shared/push.mts";

function unauth() {
  return Response.json({ error: "Please log in first to save changes." }, { status: 401 });
}
function forbid(msg = "You do not have permission for this action.") {
  return Response.json({ error: msg }, { status: 403 });
}

export default async (req: Request, _ctx: Context) => {
  if (!checkOrigin(req)) return forbid("Forbidden cross-origin request.");
  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/api\/db\/?/, "").replace(/\/$/, "");
  const parts = path.split("/").filter(Boolean);
  const method = req.method;
  const db = getDB();

  try {
    // --- PUBLIC READ-SAFE ACTIONS ---
    // POST /api/db/messes/:id/visit
    if (parts[0] === "messes" && parts[2] === "visit" && method === "POST") {
      await db.sql`UPDATE messes SET profile_visits = profile_visits + 1 WHERE id = ${parts[1]}`;
      return Response.json({ ok: true });
    }

    // All other mutations require a real authenticated server session!
    const user = await getSessionUser(req);
    if (!user) return unauth();

    const body = method === "DELETE" ? {} : await req.json().catch(() => ({}));

    // --- NOTIFICATIONS ---
    if (parts[0] === "notifications" && parts[1] === "read" && method === "POST") {
      await db.sql`UPDATE notifications SET read = TRUE`;
      return Response.json({ ok: true });
    }
    if (parts[0] === "notifications" && method === "POST") {
      if (user.role !== "owner" && user.role !== "admin") return forbid();
      const id = genId("n");
      await db.sql`
        INSERT INTO notifications (id, mess_id, title, body, read)
        VALUES (${id}, ${String(body.messId || "")}, ${String(body.title || "").slice(0, 140)}, ${String(body.body || "").slice(0, 400)}, FALSE)
      `;
      await dispatchPushToUsers({
        title: String(body.title || "NutriSpot Update").slice(0, 100),
        body: String(body.body || "").slice(0, 200),
        url: "/student.html?screen=today"
      }).catch(() => {});
      return Response.json({ ok: true, id }, { status: 201 });
    }

    // --- USER PREFS (FAVORITES / RECENT / BUDGET) ---
    if (parts[0] === "favorites" && parts[1] === "toggle" && method === "POST") {
      const messId = String(body.messId || "");
      const exists = user.favorites.includes(messId);
      const next = exists ? user.favorites.filter((x) => x !== messId) : [...user.favorites, messId];
      await db.sql`UPDATE users SET favorites = ${JSON.stringify(next)}::jsonb WHERE id = ${user.id}`;
      return Response.json({ saved: !exists, favorites: next });
    }
    if (parts[0] === "recent" && method === "POST") {
      const messId = String(body.messId || "");
      const next = [messId, ...user.recent.filter((x) => x !== messId)].slice(0, 6);
      await db.sql`UPDATE users SET recent_messes = ${JSON.stringify(next)}::jsonb WHERE id = ${user.id}`;
      return Response.json({ recent: next });
    }
    if (parts[0] === "budget" && method === "POST") {
      const target = Math.max(100, Number(body.target) || 3500);
      await db.sql`UPDATE users SET budget_target = ${target} WHERE id = ${user.id}`;
      return Response.json({ budgetTarget: target });
    }

    // --- PRIVATE STUDENT INTAKE LOGS (Strictly scoped to user.id!) ---
    if (parts[0] === "intake") {
      if (user.role !== "student") return forbid("Only students can log personal nutrition intake.");
      if (method === "POST" && parts.length === 1) {
        const id = body.id ? String(body.id) : genId("in");
        const rows = await db.sql`
          INSERT INTO student_intake_logs (
            id, student_id, log_date, meal, mess_id, mess_name, item_id, item_name,
            serving_weight, unit, indb_code, ml_density, grams_per_piece,
            nutrition_source, ai_per_100g, ai_ingredients, servings, extra_helpings
          ) VALUES (
            ${id}, ${user.id}, ${String(body.date || new Date().toISOString().slice(0, 10))},
            ${String(body.meal || "lunch")}, ${body.messId ? String(body.messId) : null},
            ${String(body.messName || "")}, ${String(body.itemId || "")}, ${String(body.itemName || "").slice(0, 120)},
            ${Number(body.servingWeight) || 1}, ${["g", "ml", "pcs"].includes(body.unit) ? body.unit : "g"},
            ${body.indbCode ? String(body.indbCode) : null},
            ${body.mlDensity != null ? Number(body.mlDensity) : null},
            ${body.gramsPerPiece != null ? Number(body.gramsPerPiece) : null},
            ${["indb", "ai", "missing"].includes(body.nutritionSource) ? body.nutritionSource : "missing"},
            ${body.aiPer100g ? JSON.stringify(body.aiPer100g) : null}::jsonb,
            ${JSON.stringify(Array.isArray(body.aiIngredients) ? body.aiIngredients : [])}::jsonb,
            ${Math.max(0.5, Number(body.servings) || 1)},
            ${Math.max(0, Number(body.extraHelpings) || 0)}
          )
          RETURNING *
        `;
        return Response.json({ record: rowToIntake(rows[0] as Record<string, any>) }, { status: 201 });
      }
      if (method === "PUT" && parts.length === 2) {
        const rows = await db.sql`
          UPDATE student_intake_logs
          SET log_date = ${String(body.date)},
              meal = ${String(body.meal)},
              servings = ${Math.max(0.5, Number(body.servings) || 1)},
              extra_helpings = ${Math.max(0, Number(body.extraHelpings) || 0)}
          WHERE id = ${parts[1]} AND student_id = ${user.id}
          RETURNING *
        `;
        if (!rows.length) return Response.json({ error: "Intake record not found." }, { status: 404 });
        return Response.json({ record: rowToIntake(rows[0] as Record<string, any>) });
      }
      if (method === "DELETE" && parts.length === 2) {
        const rows = await db.sql`
          DELETE FROM student_intake_logs WHERE id = ${parts[1]} AND student_id = ${user.id} RETURNING id
        `;
        if (!rows.length) return Response.json({ error: "Intake record not found." }, { status: 404 });
        return Response.json({ ok: true });
      }
    }

    // --- PRIVATE STUDENT BUDGET EXPENSES ---
    if (parts[0] === "expenses") {
      if (user.role !== "student") return forbid("Only students can manage budget expenses.");
      if (method === "POST" && parts.length === 1) {
        const id = genId("exp");
        const rows = await db.sql`
          INSERT INTO expenses (id, student_id, expense_date, mess_name, meal, amount, note)
          VALUES (${id}, ${user.id}, ${String(body.date || new Date().toISOString().slice(0, 10))},
                  ${String(body.messName || "")}, ${String(body.meal || "lunch")},
                  ${Math.max(0, Number(body.amount) || 0)}, ${String(body.note || "").slice(0, 160)})
          RETURNING *
        `;
        const e = rows[0] as Record<string, any>;
        return Response.json({ expense: { id: e.id, date: e.expense_date, messName: e.mess_name, meal: e.meal, amount: Number(e.amount), note: e.note || "" } }, { status: 201 });
      }
      if (method === "DELETE" && parts.length === 2) {
        await db.sql`DELETE FROM expenses WHERE id = ${parts[1]} AND student_id = ${user.id}`;
        return Response.json({ ok: true });
      }
    }

    // --- MESSES & REVIEWS ---
    if (parts[0] === "messes") {
      // Save / update mess (Owner owns mess OR Admin updates FSSAI)
      if (method === "POST" && parts.length === 1) {
        if (user.role !== "owner" && user.role !== "admin") return forbid();
        const id = body.id ? String(body.id) : genId("mess");
        const existingRows = await db.sql`SELECT * FROM messes WHERE id = ${id} LIMIT 1`;
        if (existingRows.length) {
          const ex = existingRows[0] as Record<string, any>;
          if (user.role === "owner" && ex.owner_id !== user.id && user.messId !== id) {
            return forbid("You can only edit your own mess.");
          }
          // Only Admin can mark FSSAI verified!
          let fssaiStatus = String(body.fssaiStatus ?? ex.fssai_status);
          let fssaiCheckedAt = body.fssaiCheckedAt ?? ex.fssai_checked_at;
          if (user.role !== "admin") {
            if (body.fssaiNumber !== undefined && String(body.fssaiNumber) !== ex.fssai_number) {
              fssaiStatus = "owner-provided";
              fssaiCheckedAt = null;
            } else {
              fssaiStatus = ex.fssai_status;
              fssaiCheckedAt = ex.fssai_checked_at;
            }
          }
          const updated = await db.sql`
            UPDATE messes SET
              name = ${String(body.name ?? ex.name)},
              category = ${["veg", "non-veg", "both"].includes(body.category) ? body.category : ex.category},
              service_modes = ${JSON.stringify(Array.isArray(body.serviceModes) ? body.serviceModes : ex.service_modes)}::jsonb,
              delivery_fee = ${Number(body.deliveryFee ?? ex.delivery_fee)},
              delivery_time_min = ${Number(body.deliveryTimeMin ?? ex.delivery_time_min)},
              takeaway_prep_min = ${Number(body.takeawayPrepMin ?? ex.takeaway_prep_min)},
              address = ${String(body.address ?? ex.address)},
              contact_phone = ${String(body.contactPhone ?? ex.contact_phone)},
              description = ${String(body.description ?? ex.description)},
              fssai_number = ${String(body.fssaiNumber ?? ex.fssai_number)},
              fssai_status = ${fssaiStatus},
              fssai_checked_at = ${fssaiCheckedAt},
              kitchen_photos = ${JSON.stringify(Array.isArray(body.kitchenPhotos) ? body.kitchenPhotos : ex.kitchen_photos)}::jsonb,
              timings = ${JSON.stringify(body.timings ?? ex.timings)}::jsonb,
              waiting = ${JSON.stringify(body.waiting ?? ex.waiting)}::jsonb,
              pricing = ${JSON.stringify(body.pricing ?? ex.pricing)}::jsonb,
              offers = ${JSON.stringify(Array.isArray(body.offers) ? body.offers : ex.offers)}::jsonb,
              meal_photos = ${JSON.stringify(body.mealPhotos ?? ex.meal_photos)}::jsonb,
              menu = ${JSON.stringify(body.menu ?? ex.menu)}::jsonb,
              menu_last_updated = NOW()
            WHERE id = ${id}
            RETURNING *
          `;
          const revRows = await db.sql`SELECT * FROM reviews WHERE mess_id = ${id} ORDER BY created_at DESC`;
          return Response.json({ mess: rowToMess(updated[0] as Record<string, any>, (revRows as Record<string, any>[]).map(rowToReview)) });
        }
        return Response.json({ error: "Register a new mess via /api/auth/register." }, { status: 400 });
      }

      if (method === "DELETE" && parts.length === 2) {
        if (user.role !== "owner" && user.role !== "admin") return forbid();
        const rows = await db.sql`SELECT owner_id FROM messes WHERE id = ${parts[1]} LIMIT 1`;
        if (!rows.length) return Response.json({ error: "Mess not found." }, { status: 404 });
        if (user.role === "owner" && (rows[0] as any).owner_id !== user.id && user.messId !== parts[1]) {
          return forbid("You can only delete your own mess.");
        }
        await db.sql`DELETE FROM messes WHERE id = ${parts[1]}`;
        return Response.json({ ok: true });
      }

      // POST /api/db/messes/:id/reviews (strictly verified diners only!)
      if (parts[2] === "reviews" && parts.length === 3 && method === "POST") {
        if (user.role !== "student") return forbid("Only registered students can post reviews.");
        const messId = parts[1];
        const eligible = await db.sql`
          SELECT id FROM bookings
          WHERE student_id = ${user.id} AND mess_id = ${messId}
            AND (status = 'completed' OR qr_used = TRUE)
          LIMIT 1
        `;
        if (!eligible.length) {
          return forbid("Only students with a completed booking or scanned QR pass can review.");
        }
        const taste = Math.min(5, Math.max(1, Number(body.taste) || 4));
        const quantity = Math.min(5, Math.max(1, Number(body.quantity) || 4));
        const hygiene = Math.min(5, Math.max(1, Number(body.hygiene) || 4));
        const service = Math.min(5, Math.max(1, Number(body.service) || 4));
        const value = Math.min(5, Math.max(1, Number(body.value) || 4));
        const rating = Math.round(((taste + quantity + hygiene + service + value) / 5) * 10) / 10;
        const rId = genId("rev");
        const dateStr = new Date().toISOString().slice(0, 10);
        await db.sql`
          INSERT INTO reviews (id, mess_id, student_id, student_name, review_date, taste, quantity, hygiene, service, value, rating, comment, owner_reply)
          VALUES (${rId}, ${messId}, ${user.id}, ${user.name}, ${dateStr}, ${taste}, ${quantity}, ${hygiene}, ${service}, ${value}, ${rating}, ${String(body.comment || "").slice(0, 600)}, '')
        `;
        const allRevs = await db.sql`SELECT * FROM reviews WHERE mess_id = ${messId} ORDER BY created_at DESC`;
        const avgRating = Math.round((allRevs.reduce((a: number, r: any) => a + Number(r.rating), 0) / allRevs.length) * 10) / 10;
        const avgHyg = Math.round((allRevs.reduce((a: number, r: any) => a + Number(r.hygiene), 0) / allRevs.length) * 10) / 10;
        await db.sql`
          UPDATE messes SET review_count = ${allRevs.length}, rating = ${avgRating}, hygiene_rating = ${avgHyg} WHERE id = ${messId}
        `;
        const mRow = await db.sql`SELECT * FROM messes WHERE id = ${messId}`;
        return Response.json({ mess: rowToMess(mRow[0] as Record<string, any>, (allRevs as Record<string, any>[]).map(rowToReview)) }, { status: 201 });
      }

      // POST /api/db/messes/:id/reviews/:reviewId/reply
      if (parts[2] === "reviews" && parts[4] === "reply" && method === "POST") {
        if (user.role !== "owner" && user.role !== "admin") return forbid();
        const mRow = await db.sql`SELECT owner_id FROM messes WHERE id = ${parts[1]} LIMIT 1`;
        if (!mRow.length) return Response.json({ error: "Mess not found." }, { status: 404 });
        if (user.role === "owner" && (mRow[0] as any).owner_id !== user.id && user.messId !== parts[1]) return forbid();
        await db.sql`
          UPDATE reviews SET owner_reply = ${String(body.replyText || "").slice(0, 400)}
          WHERE id = ${parts[3]} AND mess_id = ${parts[1]}
        `;
        return Response.json({ ok: true });
      }
    }

    // --- NGO ADMIN APPROVAL ---
    if (parts[0] === "ngos" && parts[2] === "status" && method === "POST") {
      if (user.role !== "admin") return forbid("Only Admin can approve or reject NGOs.");
      const st = String(body.status || "");
      if (!["pending", "approved", "rejected"].includes(st)) return Response.json({ error: "Invalid status." }, { status: 400 });
      const rows = await db.sql`UPDATE ngos SET status = ${st} WHERE id = ${parts[1]} RETURNING *`;
      if (!rows.length) return Response.json({ error: "NGO not found." }, { status: 404 });
      return Response.json({ ngo: rowToNGO(rows[0] as Record<string, any>) });
    }

    // --- SURPLUS FOOD (Atomic single-NGO claim!) ---
    if (parts[0] === "surplus") {
      await expireOldSurplus();
      if (method === "POST" && parts.length === 1) {
        if (user.role !== "owner" && user.role !== "admin") return forbid("Only mess owners can post surplus food.");
        const messId = String(body.messId || user.messId || "");
        const mRows = await db.sql`SELECT id, name, owner_id FROM messes WHERE id = ${messId} LIMIT 1`;
        if (!mRows.length) return Response.json({ error: "Mess not found." }, { status: 404 });
        const mess = mRows[0] as any;
        if (user.role === "owner" && mess.owner_id !== user.id && user.messId !== mess.id) return forbid();
        if (!body.safetyConfirmed) return Response.json({ error: "Please confirm the food is untouched and safe." }, { status: 400 });
        const id = genId("sur");
        const qty = Math.max(0.5, Number(body.quantity) || 1);
        const unit = body.unit === "servings" ? "servings" : "kg";
        const rows = await db.sql`
          INSERT INTO surplus_listings (
            id, is_demo, mess_id, mess_name, food_items, quantity, unit, servings_estimate,
            veg_type, cooked_at, safe_till_iso, pickup_address, photo, safety_confirmed, status
          ) VALUES (
            ${id}, FALSE, ${mess.id}, ${mess.name}, ${String(body.foodItems || "").slice(0, 200)},
            ${qty}, ${unit}, ${Number(body.servingsEstimate) || (unit === "kg" ? Math.round(qty * 3) : Math.round(qty))},
            ${body.vegType === "non-veg" ? "non-veg" : "veg"}, ${String(body.cookedAt || "")},
            ${new Date(body.safeTillISO || Date.now() + 3 * 3600000).toISOString()},
            ${String(body.pickupAddress || "")}, ${String(body.photo || "")}, TRUE, 'available'
          ) RETURNING *
        `;
        return Response.json({ listing: rowToSurplus(rows[0] as Record<string, any>) }, { status: 201 });
      }
      if (parts[2] === "claim" && method === "POST") {
        if (user.role !== "ngo" || !user.ngoId) return forbid("Only approved NGOs can claim surplus food.");
        const ngoRows = await db.sql`SELECT * FROM ngos WHERE id = ${user.ngoId} LIMIT 1`;
        if (!ngoRows.length || (ngoRows[0] as any).status !== "approved") {
          return forbid("Only Admin-approved NGOs can claim surplus food.");
        }
        const ngo = ngoRows[0] as any;
        const updated = await db.sql`
          UPDATE surplus_listings
          SET status = 'claimed', claimed_by_ngo_id = ${ngo.id}, claimed_by_ngo_name = ${ngo.org_name}, claimed_at = NOW()
          WHERE id = ${parts[1]} AND status = 'available' AND safe_till_iso >= NOW()
          RETURNING *
        `;
        if (!updated.length) {
          return Response.json({ error: "Listing is already claimed, expired, or not found." }, { status: 409 });
        }
        return Response.json({ listing: rowToSurplus(updated[0] as Record<string, any>) });
      }
      if (parts[2] === "collect" && method === "POST") {
        if (user.role !== "ngo" || !user.ngoId) return forbid();
        const updated = await db.sql`
          UPDATE surplus_listings
          SET status = 'collected', pickup_condition_note = ${String(body.conditionNote || "Condition checked and accepted.").slice(0, 300)}, collected_at = NOW()
          WHERE id = ${parts[1]} AND claimed_by_ngo_id = ${user.ngoId} AND status = 'claimed'
          RETURNING *
        `;
        if (!updated.length) return Response.json({ error: "Only the claiming NGO can mark this collected." }, { status: 409 });
        return Response.json({ listing: rowToSurplus(updated[0] as Record<string, any>) });
      }
    }

    // --- BOOKINGS & TRANSACTIONAL SINGLE-USE QR PASS ---
    if (parts[0] === "bookings") {
      if (parts[1] === "redeem" && method === "POST") {
        if (user.role !== "owner" && user.role !== "admin") return forbid("Only mess owners can redeem meal passes.");
        const passCode = String(body.passCode || "").trim().toUpperCase();
        const messId = String(body.messId || user.messId || "");
        const client = await db.pool.connect();
        try {
          await client.query("BEGIN");
          const res = await client.query(
            `SELECT * FROM bookings WHERE UPPER(pass_code) = $1 AND ($2 = '' OR mess_id = $2) FOR UPDATE`,
            [passCode, messId]
          );
          if (!res.rows.length) {
            await client.query("ROLLBACK");
            return Response.json({ error: `No meal pass found for code ${passCode} at this mess.` }, { status: 404 });
          }
          const bk = res.rows[0];
          if (bk.qr_used || bk.status === "completed") {
            await client.query("ROLLBACK");
            return Response.json({ error: "This pass was already used once." }, { status: 409 });
          }
          if (bk.status === "cancelled") {
            await client.query("ROLLBACK");
            return Response.json({ error: "This booking was cancelled." }, { status: 409 });
          }
          const upd = await client.query(
            `UPDATE bookings SET qr_used = TRUE, status = 'completed', redeemed_at = NOW() WHERE id = $1 RETURNING *`,
            [bk.id]
          );
          await client.query("COMMIT");
          return Response.json({ booking: rowToBooking(upd.rows[0]) });
        } catch (e) {
          await client.query("ROLLBACK");
          throw e;
        } finally {
          client.release();
        }
      }

      if (parts[2] === "status" && method === "POST") {
        if (user.role !== "owner" && user.role !== "admin") return forbid();
        const st = String(body.status || "");
        if (!["confirmed", "completed", "cancelled"].includes(st)) return Response.json({ error: "Invalid status." }, { status: 400 });
        const bRows = await db.sql`SELECT * FROM bookings WHERE id = ${parts[1]} LIMIT 1`;
        if (!bRows.length) return Response.json({ error: "Booking not found." }, { status: 404 });
        if (user.role === "owner" && user.messId !== (bRows[0] as any).mess_id) return forbid();
        const qrUsed = st === "completed" ? true : Boolean((bRows[0] as any).qr_used);
        const upd = await db.sql`UPDATE bookings SET status = ${st}, qr_used = ${qrUsed} WHERE id = ${parts[1]} RETURNING *`;
        return Response.json({ booking: rowToBooking(upd[0] as Record<string, any>) });
      }

      if (method === "POST" && parts.length === 1) {
        if (user.role !== "student") return forbid("Please log in as a student to book a meal.");
        const id = "BK-" + genId("b").slice(-6).toUpperCase();
        const passCode = "MF-" + Math.floor(1000 + Math.random() * 9000);
        const pm = body.paymentMethod === "cod" ? "cod" : "pay_at_mess";
        const rows = await db.sql`
          INSERT INTO bookings (
            id, pass_code, mess_id, mess_name, student_id, student_name, student_phone,
            plan_type, meal_type, order_mode, delivery_address, meal_date, amount, status, qr_used,
            payment_method, payment_status
          ) VALUES (
            ${id}, ${passCode}, ${String(body.messId)}, ${String(body.messName || "")},
            ${user.id}, ${String(body.studentName || user.name)}, ${String(body.studentPhone || user.phone || "")},
            ${String(body.planType || "Single Meal")}, ${String(body.mealType || "lunch")},
            ${["dine-in", "takeaway", "delivery"].includes(body.orderMode) ? body.orderMode : "dine-in"},
            ${String(body.deliveryAddress || "")}, ${String(body.date || new Date().toISOString().slice(0, 10))},
            ${Math.max(0, Number(body.amount) || 0)}, 'confirmed', FALSE,
            ${pm}, 'pending'
          ) RETURNING *
        `;
        return Response.json({ booking: rowToBooking(rows[0] as Record<string, any>) }, { status: 201 });
      }
    }

    // --- ATTENDANCE ("Am I Eating Today?") ---
    if (parts[0] === "attendance" && method === "POST") {
      if (user.role !== "student") return forbid("Please log in as a student.");
      const id = genId("att");
      const choice = body.choice === "no" ? "no" : "yes";
      const rows = await db.sql`
        INSERT INTO attendance (id, mess_id, student_id, student_name, meal_date, meal, choice, updated_at)
        VALUES (${id}, ${String(body.messId)}, ${user.id}, ${user.name}, ${String(body.date)}, ${String(body.meal)}, ${choice}, NOW())
        ON CONFLICT (mess_id, student_id, meal_date, meal)
        DO UPDATE SET choice = EXCLUDED.choice, updated_at = NOW()
        RETURNING *
      `;
      const a = rows[0] as Record<string, any>;
      return Response.json({ attendance: { id: a.id, messId: a.mess_id, studentId: a.student_id, studentName: a.student_name, date: a.meal_date, meal: a.meal, choice: a.choice, updatedAt: a.updated_at } });
    }

    // --- WASTE LOGS ---
    if (parts[0] === "waste" && method === "POST") {
      if (user.role !== "owner" && user.role !== "admin") return forbid();
      const id = genId("w");
      const rows = await db.sql`
        INSERT INTO waste_logs (id, mess_id, log_date, meal, cooked_kg, eaten_kg, donated_kg, thrown_kg, top_leftover_dish)
        VALUES (${id}, ${String(body.messId || user.messId)}, ${String(body.date)}, ${String(body.meal)},
                ${Number(body.cookedKg) || 0}, ${Number(body.eatenKg) || 0}, ${Number(body.donatedKg) || 0},
                ${Number(body.thrownKg) || 0}, ${String(body.topLeftoverDish || "")})
        RETURNING *
      `;
      const w = rows[0] as Record<string, any>;
      return Response.json({ log: { id: w.id, messId: w.mess_id, date: w.log_date, meal: w.meal, cookedKg: Number(w.cooked_kg), eatenKg: Number(w.eaten_kg), donatedKg: Number(w.donated_kg), thrownKg: Number(w.thrown_kg), topLeftoverDish: w.top_leftover_dish } }, { status: 201 });
    }

    // --- MEAL PAUSES ---
    if (parts[0] === "pauses") {
      if (method === "POST" && parts.length === 1) {
        if (user.role !== "student") return forbid();
        const id = genId("p");
        const rows = await db.sql`
          INSERT INTO pauses (id, mess_id, student_id, student_name, from_date, to_date, days, benefit, status)
          VALUES (${id}, ${String(body.messId)}, ${user.id}, ${user.name}, ${String(body.fromDate)}, ${String(body.toDate)},
                  ${Math.max(1, Number(body.days) || 1)}, ${String(body.benefit || "extra-days")}, 'pending')
          RETURNING *
        `;
        const p = rows[0] as Record<string, any>;
        return Response.json({ pause: { id: p.id, messId: p.mess_id, studentId: p.student_id, studentName: p.student_name, fromDate: p.from_date, toDate: p.to_date, days: Number(p.days), benefit: p.benefit, status: p.status } }, { status: 201 });
      }
      if (parts[2] === "status" && method === "POST") {
        if (user.role !== "owner" && user.role !== "admin") return forbid();
        const st = ["approved", "rejected", "pending"].includes(body.status) ? body.status : "pending";
        await db.sql`UPDATE pauses SET status = ${st} WHERE id = ${parts[1]}`;
        return Response.json({ ok: true });
      }
    }

    // --- MENU POLLS ---
    if (parts[0] === "polls") {
      if (method === "POST" && parts.length === 1) {
        if (user.role !== "owner" && user.role !== "admin") return forbid();
        const id = genId("poll");
        const rows = await db.sql`
          INSERT INTO polls (id, mess_id, title, options, voters, created_at)
          VALUES (${id}, ${String(body.messId || user.messId)}, ${String(body.title || "").slice(0, 120)},
                  ${JSON.stringify(Array.isArray(body.options) ? body.options : [])}::jsonb, '[]'::jsonb,
                  ${new Date().toISOString().slice(0, 10)})
          RETURNING *
        `;
        const p = rows[0] as Record<string, any>;
        return Response.json({ poll: { id: p.id, messId: p.mess_id, title: p.title, options: p.options, voters: p.voters, createdAt: p.created_at } }, { status: 201 });
      }
      if (parts[2] === "vote" && method === "POST") {
        if (user.role !== "student") return forbid("Log in as a student to vote.");
        const client = await db.pool.connect();
        try {
          await client.query("BEGIN");
          const r = await client.query(`SELECT * FROM polls WHERE id = $1 FOR UPDATE`, [parts[1]]);
          if (!r.rows.length) {
            await client.query("ROLLBACK");
            return Response.json({ error: "Poll not found." }, { status: 404 });
          }
          const poll = r.rows[0];
          const voters: string[] = Array.isArray(poll.voters) ? poll.voters : [];
          if (voters.includes(user.id)) {
            await client.query("ROLLBACK");
            return Response.json({ error: "You already voted in this poll." }, { status: 409 });
          }
          const options = Array.isArray(poll.options) ? poll.options : [];
          const opt = options.find((o: any) => o.id === body.optionId);
          if (!opt) {
            await client.query("ROLLBACK");
            return Response.json({ error: "Option not found." }, { status: 404 });
          }
          opt.votes = Number(opt.votes || 0) + 1;
          voters.push(user.id);
          await client.query(`UPDATE polls SET options = $1::jsonb, voters = $2::jsonb WHERE id = $3`, [JSON.stringify(options), JSON.stringify(voters), parts[1]]);
          await client.query("COMMIT");
          return Response.json({ poll: { id: poll.id, messId: poll.mess_id, title: poll.title, options, voters, createdAt: poll.created_at } });
        } catch (e) {
          await client.query("ROLLBACK");
          throw e;
        } finally {
          client.release();
        }
      }
    }

    return Response.json({ error: "Endpoint not found." }, { status: 404 });
  } catch (err) {
    console.error("API error:", err);
    return Response.json({ error: err instanceof Error ? err.message : "Database error." }, { status: 500 });
  }
};

export const config: Config = {
  path: "/api/db/*"
};
