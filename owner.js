// ==========================================================================
// MESSFINDER - MESS OWNER PORTAL (Mobile-first, 5-item bottom navigation)
// Screens: Home, Menu, Bookings, Surplus, Profile
// Common tasks in <= 3 taps: update waiting time, toggle item unavailable,
// copy yesterday's menu, verify QR pass, list surplus food.
// ==========================================================================

const OState = {
  screen: "home",
  messId: "mess-01",
  meal: "lunch",
  menuTab: "items",       // items | vote
  bookingTab: "qr",       // qr | list | pauses
  bookingModeFilter: "all", // all | dine-in | takeaway | delivery
  profileTab: "details"   // details | timings | pricing | hygiene | nutrition | reviews | offers
};

let _menuDraft = null;
let _indbSearchTimer = null;

function _missingNutrientLabels(keys) {
  return (keys || []).map((k) => {
    const f = NUTRIENT_FIELDS.find((x) => x.key === k);
    return f ? f.label : k;
  });
}

function initOwnerMess() {
  const u = DB.getCurrentUser();
  if (u && u.role === "owner" && u.messId && DB.getMessById(u.messId)) {
    OState.messId = u.messId;
  } else if (!DB.getMessById(OState.messId)) {
    const first = DB.getMesses()[0];
    if (first) OState.messId = first.id;
  }
}

function getMess() { return DB.getMessById(OState.messId) || DB.getMesses()[0]; }

document.addEventListener("DOMContentLoaded", () => {
  if (!enforcePortalLock("owner")) return;
  initOwnerMess();
  renderOwnerApp();
});
window.addEventListener("messfinder:langchange", renderOwnerApp);
window.addEventListener("nutrispot:synced", () => {
  if (!enforcePortalLock("owner")) return;
  initOwnerMess();
  syncLockedPortalUI();
  renderOwnerApp();
});

function goOwnerScreen(s) {
  OState.screen = s;
  renderOwnerApp();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function renderOwnerApp() {
  ["home", "menu", "bookings", "surplus", "profile"].forEach((s) => {
    const el = document.getElementById(`o-screen-${s}`);
    if (el) el.classList.toggle("hidden", s !== OState.screen);
  });
  document.querySelectorAll(".bnav-btn").forEach((b) => b.classList.toggle("active", b.dataset.screen === OState.screen));

  const m = getMess();
  if (!m) {
    document.getElementById("o-screen-home").innerHTML = `<div class="empty-state"><h3>No mess listing found</h3><button class="btn btn-primary mt-2" onclick="openAuthSheet('owner','register')">Register New Mess</button></div>`;
    return;
  }
  if (OState.screen === "home") renderOHome(m);
  if (OState.screen === "menu") renderOMenu(m);
  if (OState.screen === "bookings") renderOBookings(m);
  if (OState.screen === "surplus") renderOSurplus(m);
  if (OState.screen === "profile") renderOProfile(m);
}

// ==========================================================================
// 1. HOME (Waiting Time 1-Tap, Headcount, Stats & Waste Dashboard)
// ==========================================================================
function renderOHome(m) {
  const st = getMessOpenStatus(m);
  const wait = getVisibleWaitTime(m);
  const bookings = DB.getBookings().filter((b) => b.messId === m.id);
  const impact = DB.getImpactStats(m.id);

  // "Am I Eating Today?" expected headcount (Yes / No / No response shown separately)
  const today = todayISO();
  const attList = DB.getAttendance().filter((a) => a.messId === m.id && a.date === today);
  const subscribers = 4; // Demo subscriber pool for clear headcount display
  const countMeal = (meal) => {
    const yes = attList.filter((a) => a.meal === meal && a.choice === "yes").length;
    const no = attList.filter((a) => a.meal === meal && a.choice === "no").length;
    const none = Math.max(0, subscribers - yes - no);
    return { yes, no, none };
  };
  const lunchC = countMeal("lunch");
  const dinnerC = countMeal("dinner");

  // Waste Dashboard totals (last 7 days)
  const weekAgo = Date.now() - 7 * 86400000;
  const wLogs = DB.getWasteLogs(m.id).filter((w) => new Date(w.date).getTime() >= weekAgo);
  const wCooked = wLogs.reduce((s, w) => s + Number(w.cookedKg || 0), 0);
  const wEaten = wLogs.reduce((s, w) => s + Number(w.eatenKg || 0), 0);
  const wDonated = wLogs.reduce((s, w) => s + Number(w.donatedKg || 0), 0);
  const wThrown = wLogs.reduce((s, w) => s + Number(w.thrownKg || 0), 0);
  const dishCounts = {};
  wLogs.forEach((w) => {
    if (w.topLeftoverDish) dishCounts[w.topLeftoverDish] = (dishCounts[w.topLeftoverDish] || 0) + Number(w.donatedKg || 0) + Number(w.thrownKg || 0);
  });
  const topLeftovers = Object.entries(dishCounts).sort((a, b) => b[1] - a[1]).slice(0, 3);

  const isLoggedOwner = Boolean(DB.getCurrentUser() && DB.getCurrentUser().role === "owner");
  const switcher = DB.getMesses().map((x) => `<option value="${x.id}" ${x.id === m.id ? "selected" : ""}>${escapeHTML(x.name)}</option>`).join("");

  document.getElementById("o-screen-home").innerHTML = `
    <div class="card">
      <div class="flex-between flex-wrap mb-1">
        <span class="badge ${st.badgeClass}">${escapeHTML(st.label)}</span>
        <span class="demo-pill">${t("demo_badge")}</span>
      </div>
      <h2>${escapeHTML(m.name)}</h2>
      <div class="badge-row mt-1">${renderServiceModeBadges(m)}</div>
      ${!isLoggedOwner ? `
        <div class="field mt-1" style="margin-bottom:0;">
          <label class="text-xs text-muted">Preview demo mess listing (guest view)</label>
          <select class="select" onchange="OState.messId=this.value;renderOwnerApp()">${switcher}</select>
        </div>
      ` : ""}
    </div>

    <!-- Stats Row -->
    <div class="grid-3">
      <div class="stat-box"><div class="s-val">${m.profileVisits || 0}</div><div class="s-lbl">Profile visits</div></div>
      <div class="stat-box"><div class="s-val text-accent">${bookings.length}</div><div class="s-lbl">Bookings</div></div>
      <div class="stat-box"><div class="s-val text-green">${impact.kg}kg</div><div class="s-lbl">Food saved</div></div>
    </div>

    <!-- 1-Tap Waiting Time + Queue Calculator -->
    <div class="card">
      <div class="flex-between flex-wrap mb-1">
        <h3>⏱️ Live Waiting Time</h3>
        <span class="text-xs text-muted">${wait ? `${t("last_updated")}: ${wait.ageMin}m ago` : "Hidden (>30 min old)"}</span>
      </div>
      <div class="chip-row mb-1">
        ${[[0, "No wait"], [5, "5 min"], [10, "10 min"], [20, "20 min"], [30, "30+ min"]].map(([mins, lbl]) => `
          <button class="chip-btn ${wait && m.waiting.mode === "quick" && m.waiting.minutes === mins ? "active" : ""}" onclick="setQuickWait(${mins})">${lbl}</button>
        `).join("")}
      </div>
      <div class="divider"></div>
      <form class="form-2col" onsubmit="setQueueWait(event)">
        <div class="field" style="margin-bottom:0;">
          <label class="text-xs">People in queue</label>
          <input id="qPeople" class="input" type="number" inputmode="numeric" min="0" value="${m.waiting ? m.waiting.queueCount : 0}" />
        </div>
        <div class="field" style="margin-bottom:0;">
          <label class="text-xs">Avg min / person</label>
          <input id="qAvg" class="input" type="number" step="0.5" inputmode="decimal" min="0.5" value="${m.waiting ? m.waiting.avgMinPerPerson : 1.5}" />
        </div>
        <button type="submit" class="btn btn-secondary btn-sm" style="grid-column:1/-1;">Calculate from Queue</button>
      </form>
      ${wait ? `<p class="text-xs text-green mt-1">Showing to students: <strong>${wait.label}</strong> (auto-hides after 30 min).</p>` : `<p class="text-xs text-muted mt-1">Not shown to students because last update is over 30 min old.</p>`}
    </div>

    <!-- Expected Headcount ("Am I Eating Today?") -->
    <div class="card">
      <h3>👥 Expected Headcount (Today)</h3>
      <p class="text-xs text-muted mb-1">From student Yes/No taps before cutoff (demo pool: ${subscribers} subscribers).</p>
      <div class="stack-sm">
        <div class="card-soft">
          <strong>☀️ Lunch</strong>
          <div class="grid-3 mt-1">
            <div class="stat-box"><div class="s-val text-green">${lunchC.yes}</div><div class="s-lbl">Yes</div></div>
            <div class="stat-box"><div class="s-val text-red">${lunchC.no}</div><div class="s-lbl">No</div></div>
            <div class="stat-box"><div class="s-val text-muted">${lunchC.none}</div><div class="s-lbl">${t("no_response")}</div></div>
          </div>
        </div>
        <div class="card-soft">
          <strong>🌙 Dinner</strong>
          <div class="grid-3 mt-1">
            <div class="stat-box"><div class="s-val text-green">${dinnerC.yes}</div><div class="s-lbl">Yes</div></div>
            <div class="stat-box"><div class="s-val text-red">${dinnerC.no}</div><div class="s-lbl">No</div></div>
            <div class="stat-box"><div class="s-val text-muted">${dinnerC.none}</div><div class="s-lbl">${t("no_response")}</div></div>
          </div>
        </div>
      </div>
    </div>

    <!-- Waste Dashboard -->
    <div class="card">
      <div class="flex-between mb-1">
        <h3>📊 ${t("waste_dashboard")} (7 days)</h3>
        <button class="btn btn-primary btn-sm" onclick="openWasteLogSheet()">+ Log Meal</button>
      </div>
      <div class="grid-2">
        <div class="stat-box"><div class="s-val">${wCooked.toFixed(1)} kg</div><div class="s-lbl">Cooked</div></div>
        <div class="stat-box"><div class="s-val text-green">${wEaten.toFixed(1)} kg</div><div class="s-lbl">Eaten</div></div>
        <div class="stat-box"><div class="s-val text-accent">${wDonated.toFixed(1)} kg</div><div class="s-lbl">Donated</div></div>
        <div class="stat-box"><div class="s-val text-red">${wThrown.toFixed(1)} kg</div><div class="s-lbl">Thrown away</div></div>
      </div>
      ${wCooked > 0 ? `
        <div class="mt-2">
          <div class="text-xs text-muted mb-1">Eaten: ${Math.round((wEaten / wCooked) * 100)}% · Donated: ${Math.round((wDonated / wCooked) * 100)}% · Thrown: ${Math.round((wThrown / wCooked) * 100)}%</div>
          <div class="bar-bg"><div class="bar-fill green" style="width:${Math.round((wEaten / wCooked) * 100)}%"></div></div>
        </div>
      ` : ""}
      ${topLeftovers.length ? `
        <div class="mt-2">
          <strong class="text-sm">Most leftover dishes:</strong>
          <div class="badge-row mt-1">${topLeftovers.map(([d, kg]) => `<span class="badge badge-both">${escapeHTML(d)}: ${kg.toFixed(1)} kg</span>`).join("")}</div>
        </div>
      ` : ""}
    </div>
  `;
}

function setQuickWait(mins) {
  const m = getMess();
  m.waiting = { ...m.waiting, mode: "quick", minutes: mins, updatedAt: new Date().toISOString() };
  DB.saveMess(m);
  DB.addNotification(m.id, `Wait time updated: ${m.name}`, mins === 0 ? "No wait right now!" : `Wait time is ~${mins} min.`);
  showToast(`Waiting time set to ${mins === 0 ? "No wait" : mins + " min"}!`, "success");
  renderOHome(m);
}

function setQueueWait(e) {
  e.preventDefault();
  const q = Math.max(0, Number(document.getElementById("qPeople").value) || 0);
  const avg = Math.max(0.5, Number(document.getElementById("qAvg").value) || 1.5);
  const est = Math.round(q * avg);
  const m = getMess();
  m.waiting = { mode: "queue", queueCount: q, avgMinPerPerson: avg, minutes: est, updatedAt: new Date().toISOString() };
  DB.saveMess(m);
  showToast(`Queue estimate saved: ~${est} min (${q} × ${avg} min)`, "success");
  renderOHome(m);
}

function openWasteLogSheet() {
  openSheet({
    id: "wasteSheet",
    title: "Record Meal Food Figures (kg)",
    onBack: () => closeSheet("wasteSheet"),
    bodyHTML: `
      <form onsubmit="submitWasteLog(event)">
        <div class="form-2col">
          <div class="field"><label>Date</label><input id="wlDate" class="input" type="date" value="${todayISO()}" required /></div>
          <div class="field"><label>Meal</label><select id="wlMeal" class="select"><option>breakfast</option><option selected>lunch</option><option>snacks</option><option>dinner</option></select></div>
        </div>
        <div class="form-2col">
          <div class="field"><label>Cooked (kg)</label><input id="wlCooked" class="input" type="number" step="0.1" inputmode="decimal" required /></div>
          <div class="field"><label>Eaten (kg)</label><input id="wlEaten" class="input" type="number" step="0.1" inputmode="decimal" required /></div>
          <div class="field"><label>Donated (kg)</label><input id="wlDonated" class="input" type="number" step="0.1" inputmode="decimal" value="0" required /></div>
          <div class="field"><label>Thrown away (kg)</label><input id="wlThrown" class="input" type="number" step="0.1" inputmode="decimal" value="0" required /></div>
        </div>
        <div class="field"><label>Most leftover dish</label><input id="wlDish" class="input" placeholder="e.g. Steamed Rice" /></div>
        <button type="submit" class="btn btn-primary btn-block">Save to Waste Dashboard</button>
      </form>
    `
  });
}

function submitWasteLog(e) {
  e.preventDefault();
  DB.addWasteLog({
    messId: OState.messId,
    date: document.getElementById("wlDate").value,
    meal: document.getElementById("wlMeal").value,
    cookedKg: Number(document.getElementById("wlCooked").value),
    eatenKg: Number(document.getElementById("wlEaten").value),
    donatedKg: Number(document.getElementById("wlDonated").value),
    thrownKg: Number(document.getElementById("wlThrown").value),
    topLeftoverDish: document.getElementById("wlDish").value.trim()
  });
  closeSheet("wasteSheet");
  showToast("Waste figures saved!", "success");
  renderOHome(getMess());
}

// ==========================================================================
// 2. MENU (Serving weight, servings left, Copy yesterday's menu, Today's photo, Voting)
// ==========================================================================
function renderOMenu(m) {
  const slot = OState.meal;
  const items = (m.menu && m.menu[slot]) || [];
  const rawPhoto = m.mealPhotos && m.mealPhotos[slot];
  const isTodayPhoto = rawPhoto && rawPhoto.date === todayISO();

  document.getElementById("o-screen-menu").innerHTML = `
    <div class="flex-between">
      <h2>📋 Menu &amp; Voting</h2>
      <span class="text-xs text-muted">${t("last_updated")}: ${timeAgoText(m.menuLastUpdated)}</span>
    </div>
    <div class="subtab-bar">
      <button class="subtab-btn ${OState.menuTab === "items" ? "active" : ""}" onclick="OState.menuTab='items';renderOMenu(getMess())">Daily Menu</button>
      <button class="subtab-btn ${OState.menuTab === "vote" ? "active" : ""}" onclick="OState.menuTab='vote';renderOMenu(getMess())">🗳️ Menu Voting</button>
    </div>

    ${OState.menuTab === "vote" ? renderOwnerPollsHTML(m) : `
      <div class="chip-row">
        ${[["breakfast", "🌅 Breakfast"], ["lunch", "☀️ Lunch"], ["snacks", "☕ Snacks"], ["dinner", "🌙 Dinner"]].map(([k, l]) => `
          <button class="chip-btn ${slot === k ? "active" : ""}" onclick="OState.meal='${k}';renderOMenu(getMess())">${l}</button>
        `).join("")}
      </div>

      <div class="btn-row">
        <button class="btn btn-primary" onclick="openAddMenuItemSheet()">+ Add Item</button>
        <button class="btn btn-secondary" onclick="copyYesterdayMenu('${slot}')">📑 ${t("copy_yesterday")}</button>
      </div>

      <!-- Today's Meal Photo (Camera or Gallery, compressed, date-checked!) -->
      <div class="card">
        <div class="flex-between mb-1">
          <h3>📸 Today's ${slot} photo (optional)</h3>
          ${isTodayPhoto ? `<span class="badge badge-veg">Today ${escapeHTML(rawPhoto.time)}</span>` : ""}
        </div>
        ${isTodayPhoto ? `
          <img src="${escapeHTML(rawPhoto.url)}" alt="Today's ${slot}" class="photo-preview mb-1" />
          <div class="btn-row">
            <label class="btn btn-secondary btn-sm" style="cursor:pointer;">Replace<input type="file" accept="image/*" capture="environment" class="hidden" onchange="uploadMealPhoto(event,'${slot}')" /></label>
            <button class="btn btn-danger btn-sm" onclick="deleteMealPhoto('${slot}')">Delete</button>
          </div>
        ` : `
          ${rawPhoto ? `<div class="notice notice-warn text-xs mb-1">Old photo from ${escapeHTML(rawPhoto.date)} is hidden from students. Upload a fresh photo for today!</div>` : ""}
          <div class="btn-row">
            <label class="btn btn-primary btn-sm" style="cursor:pointer;">📷 Take Photo<input type="file" accept="image/*" capture="environment" class="hidden" onchange="uploadMealPhoto(event,'${slot}')" /></label>
            <label class="btn btn-secondary btn-sm" style="cursor:pointer;">🖼️ Gallery<input type="file" accept="image/*" class="hidden" onchange="uploadMealPhoto(event,'${slot}')" /></label>
          </div>
        `}
      </div>

      <!-- Full Meal Nutrition Total -->
      ${items.length ? (() => {
        const mealNut = computeMealNutrition(items);
        return `
          <details class="card">
            <summary class="fw-700" style="cursor:pointer;list-style:none;">
              <div class="flex-between flex-wrap" style="gap:6px;">
                <span style="text-transform:capitalize;">📊 Full ${slot} Nutrition Total</span>
                <span class="badge ${mealNut.isIncomplete ? "badge-both" : "badge-veg"}">${mealNut.isIncomplete ? "Incomplete" : "Complete"}</span>
              </div>
              ${renderNutritionGridHTML(mealNut.totals, mealNut.status, { compact: true, isIncomplete: mealNut.isIncomplete, missingNutrients: mealNut.missingNutrients })}
              <span class="text-xs text-accent">Tap to view all 12 nutrients ▾</span>
            </summary>
            <div class="mt-1">
              ${mealNut.anyAI ? `<div class="notice notice-info text-xs mb-1">Includes one or more <strong>AI estimate</strong> dishes.</div>` : ""}
              ${renderNutritionGridHTML(mealNut.totals, mealNut.status, { title: `Full ${slot} meal (${items.length} items)`, isIncomplete: mealNut.isIncomplete, missingNutrients: mealNut.missingNutrients })}
            </div>
          </details>
        `;
      })() : ""}

      <!-- Menu Items List -->
      <div class="stack-sm">
        ${items.length ? items.map((it, idx) => {
          const left = estimateServingsLeft(it);
          const nut = computeItemNutrition(it);
          const ehState = getExtraHelpingState(it);
          const ehBtnLbl = ehState === "free" ? "Extra: Free" : ehState === "paid" ? "Extra: Paid" : "Extra: N/A";
          return `
            <div class="card">
              <div class="flex-between">
                <strong>${it.veg ? "🌱" : "🍗"} ${escapeHTML(it.name)}</strong>
                <strong>${it.price > 0 ? money(it.price) : "Included"}</strong>
              </div>
              <p class="text-xs text-muted mt-1">${escapeHTML(it.desc || "")}</p>
              <div class="text-sm mt-1">
                ⚖️ <strong>${it.servingWeight} ${escapeHTML(it.unit)}</strong>/serving (${escapeHTML(nut.conversionFormula)}) · Left: <strong>${it.qtyRemaining} ${escapeHTML(it.unit)} (~${left} ${t("servings_left")})</strong>
              </div>
              <div class="badge-row mt-1">
                ${renderNutritionSourceBadge(nut.source, nut.sourceLabel)}
                ${renderExtraHelpingBadge(it)}
                ${it.jain ? `<span class="badge badge-veg">🕊️ Jain</span>` : ""}
                ${(it.allergens || []).map((a) => `<span class="badge badge-muted">${escapeHTML(a)}</span>`).join("")}
              </div>
              ${renderNutritionGridHTML(nut.values, {}, { compact: true, isIncomplete: nut.isIncomplete, missingNutrients: _missingNutrientLabels(nut.missingKeys) })}
              <details class="mt-1">
                <summary class="text-xs text-accent fw-700" style="cursor:pointer;">All 12 nutrients &amp; source details ▾</summary>
                <div class="mt-1">
                  ${nut.source === "ai" && nut.ingredients.length ? `<div class="text-xs text-muted mb-1"><strong>AI estimated ingredients (per 100g):</strong> ${nut.ingredients.map((g) => `${escapeHTML(g.name)} (${g.approxGramsPer100g ?? "?"}g)`).join(", ")}</div>` : ""}
                  ${renderNutritionGridHTML(nut.values, {}, { title: `${it.name} (${nut.grams || 0} g)`, isIncomplete: nut.isIncomplete, missingNutrients: _missingNutrientLabels(nut.missingKeys) })}
                </div>
              </details>
              <div class="btn-row mt-1">
                <button class="btn btn-sm ${it.available ? "btn-success" : "btn-danger"}" onclick="toggleMenuItemAvail('${slot}',${idx})">${it.available ? "✓ Available" : "✕ Unavailable"}</button>
                <button class="btn btn-secondary btn-sm" onclick="cycleExtraHelping('${slot}',${idx})">${ehBtnLbl}</button>
                <button class="btn btn-secondary btn-sm" onclick="openAddMenuItemSheet(${idx})">Edit</button>
                <button class="btn btn-secondary btn-sm" onclick="editQtyRemaining('${slot}',${idx})">Qty</button>
                <button class="btn btn-danger btn-sm" style="flex:0 0 auto;" onclick="deleteMenuItem('${slot}',${idx})">🗑️</button>
              </div>
            </div>
          `;
        }).join("") : `<div class="empty-state"><p>No items in ${slot}. Add an item or copy yesterday's menu.</p></div>`}
      </div>
    `}
  `;
}

async function uploadMealPhoto(ev, slot) {
  const file = ev.target.files && ev.target.files[0];
  if (!file) return;
  try {
    const compressed = await compressImageFile(file, 640, 0.65);
    let url = compressed;
    if (DB.isCloudEnabled()) {
      showToast("Uploading photo to Netlify Blobs...", "info");
      url = await DB.uploadPhoto(compressed, "meals");
    }
    const m = getMess();
    m.mealPhotos = m.mealPhotos || {};
    m.mealPhotos[slot] = { url, date: todayISO(), time: nowTimeHHMM() };
    m.menuLastUpdated = new Date().toISOString();
    DB.saveMess(m);
    DB.addNotification(m.id, `Today's ${slot} photo: ${m.name}`, `Fresh ${slot} photo uploaded at ${nowTimeHHMM()}.`);
    showToast("Photo uploaded to object storage for today!", "success");
    renderOMenu(m);
  } catch (err) {
    showToast(err.message, "error");
  }
}

function deleteMealPhoto(slot) {
  const m = getMess();
  if (m.mealPhotos) m.mealPhotos[slot] = null;
  DB.saveMess(m);
  showToast("Photo removed.", "info");
  renderOMenu(m);
}

function cycleExtraHelping(slot, idx) {
  const m = getMess();
  const it = m.menu[slot][idx];
  const cur = getExtraHelpingState(it);
  const next = cur === "free" ? "paid" : cur === "paid" ? "unavailable" : "free";
  it.extraHelping = next;
  it.extraSabjiFree = next === "free";
  if (next !== "free" && it.extraSabjiNote && it.extraSabjiNote.toLowerCase().includes("free")) {
    it.extraSabjiNote = "";
  }
  m.menuLastUpdated = new Date().toISOString();
  DB.saveMess(m);
  const msg = next === "free" ? "Extra helping: Free" : next === "paid" ? "Extra helping: Paid" : "Extra helping: Not available";
  showToast(msg, "success");
  renderOMenu(m);
}

function toggleExtraSabji(slot, idx) {
  cycleExtraHelping(slot, idx);
}

function toggleMenuItemAvail(slot, idx) {
  const m = getMess();
  m.menu[slot][idx].available = !m.menu[slot][idx].available;
  m.menuLastUpdated = new Date().toISOString();
  DB.saveMess(m);
  showToast(m.menu[slot][idx].available ? "Marked Available!" : "Marked Unavailable!", "success");
  renderOMenu(m);
}

function editQtyRemaining(slot, idx) {
  const m = getMess();
  const it = m.menu[slot][idx];
  const val = prompt(`Quantity remaining for ${it.name} (in ${it.unit}):`, it.qtyRemaining);
  if (val !== null && Number(val) >= 0) {
    it.qtyRemaining = Number(val);
    if (it.qtyRemaining < it.servingWeight) it.available = false;
    m.menuLastUpdated = new Date().toISOString();
    DB.saveMess(m);
    renderOMenu(m);
  }
}

function deleteMenuItem(slot, idx) {
  if (!confirm("Delete this menu item?")) return;
  const m = getMess();
  m.menu[slot].splice(idx, 1);
  m.menuLastUpdated = new Date().toISOString();
  DB.saveMess(m);
  renderOMenu(m);
}

function copyYesterdayMenu(slot) {
  const m = getMess();
  const y = m.yesterdayMenu && m.yesterdayMenu[slot];
  if (!y || !y.length) {
    // Save current as fallback demo template or warn clearly
    showToast("No saved menu from yesterday for this meal yet.", "info");
    return;
  }
  const copied = y.map((it) => ({ ...it, id: "cp-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), available: true, qtyRemaining: it.qtyPrepared }));
  m.menu[slot] = copied;
  m.menuLastUpdated = new Date().toISOString();
  DB.saveMess(m);
  showToast(`Copied ${copied.length} item(s) from yesterday!`, "success");
  renderOMenu(m);
}

function openAddMenuItemSheet(editIdx = null) {
  const slot = OState.meal;
  const m = getMess();
  const existing = editIdx !== null && m.menu && m.menu[slot] ? m.menu[slot][editIdx] : null;
  _menuDraft = existing ? {
    step: 1,
    editIdx,
    id: existing.id,
    name: existing.name || "",
    desc: existing.desc || "",
    price: Number(existing.price) || 0,
    veg: Boolean(existing.veg),
    servingWeight: Number(existing.servingWeight) || 200,
    unit: existing.unit || "g",
    mlDensity: existing.mlDensity || 1.0,
    gramsPerPiece: existing.gramsPerPiece || "",
    extraHelping: getExtraHelpingState(existing),
    extraSabjiNote: existing.extraSabjiNote || "",
    qtyPrepared: Number(existing.qtyPrepared) || 10000,
    qtyRemaining: Number(existing.qtyRemaining) || 10000,
    available: existing.available !== false,
    jain: Boolean(existing.jain),
    allergens: Array.isArray(existing.allergens) ? [...existing.allergens] : [],
    indbCode: existing.indbCode || null,
    nutritionSource: existing.nutritionSource || (existing.indbCode ? "indb" : "missing"),
    aiPer100g: existing.aiPer100g || null,
    aiIngredients: Array.isArray(existing.aiIngredients) ? [...existing.aiIngredients] : [],
    aiNotes: existing.aiNotes || "",
    indbQuery: existing.indbCode || "",
    aiLoading: false,
    aiError: ""
  } : {
    step: 1,
    editIdx: null,
    id: null,
    name: "",
    desc: "",
    price: 60,
    veg: true,
    servingWeight: 200,
    unit: "g",
    mlDensity: 1.0,
    gramsPerPiece: "",
    extraHelping: "unavailable",
    extraSabjiNote: "",
    qtyPrepared: 10000,
    qtyRemaining: 10000,
    available: true,
    jain: false,
    allergens: [],
    indbCode: null,
    nutritionSource: "missing",
    aiPer100g: null,
    aiIngredients: [],
    aiNotes: "",
    indbQuery: "",
    aiLoading: false,
    aiError: ""
  };
  renderMenuItemWizard();
}

function syncMenuDraftFromDOM() {
  if (!_menuDraft) return;
  const g = (id) => document.getElementById(id);
  if (g("miName")) _menuDraft.name = g("miName").value;
  if (g("miDesc")) _menuDraft.desc = g("miDesc").value;
  if (g("miPrice")) _menuDraft.price = Number(g("miPrice").value) || 0;
  if (g("miVeg")) _menuDraft.veg = g("miVeg").value === "true";
  if (g("miWeight")) _menuDraft.servingWeight = Number(g("miWeight").value) || 0;
  if (g("miUnit")) _menuDraft.unit = g("miUnit").value;
  if (g("miDensity")) _menuDraft.mlDensity = Number(g("miDensity").value) || 1.0;
  if (g("miGPerPc")) _menuDraft.gramsPerPiece = g("miGPerPc").value ? Number(g("miGPerPc").value) : "";
  if (g("miExtraHelping")) _menuDraft.extraHelping = g("miExtraHelping").value;
  if (g("miSabjiNote")) _menuDraft.extraSabjiNote = g("miSabjiNote").value;
  if (g("miPrep")) _menuDraft.qtyPrepared = Number(g("miPrep").value) || 0;
  if (g("miRem")) _menuDraft.qtyRemaining = Number(g("miRem").value) || 0;
  if (g("miJain")) _menuDraft.jain = g("miJain").checked;
  const allBoxes = document.querySelectorAll(".miAll");
  if (allBoxes.length) _menuDraft.allergens = Array.from(allBoxes).filter((c) => c.checked).map((c) => c.value);
}

function updateMenuConversionPreview() {
  syncMenuDraftFromDOM();
  if (!_menuDraft) return;
  const unit = _menuDraft.unit;
  const densWrap = document.getElementById("miDensityWrap");
  const pcWrap = document.getElementById("miGPerPcWrap");
  if (densWrap) densWrap.classList.toggle("hidden", unit !== "ml");
  if (pcWrap) pcWrap.classList.toggle("hidden", unit !== "pcs");

  const indb = _menuDraft.indbCode ? getINDBByCode(_menuDraft.indbCode) : null;
  const conv = convertServingToGrams(_menuDraft.servingWeight, unit, {
    mlDensity: _menuDraft.mlDensity,
    gramsPerPiece: _menuDraft.gramsPerPiece,
    indbGPerUnit: indb ? indb.gPerUnit : null,
    servingUnitLabel: indb ? indb.servingUnit : "piece"
  });
  const el = document.getElementById("miConvReadout");
  if (el) el.innerHTML = `📐 <strong>Gram conversion used:</strong> ${escapeHTML(conv.formula)}`;
}

function filterINDBPicker(q) {
  if (!_menuDraft) return;
  _menuDraft.indbQuery = q;
  clearTimeout(_indbSearchTimer);
  _indbSearchTimer = setTimeout(() => {
    const wrap = document.getElementById("miIndbList");
    if (!wrap) return;
    wrap.innerHTML = renderINDBPickerRows(q);
  }, 60);
}

function renderINDBPickerRows(q) {
  const hits = searchINDB(q, 18);
  if (!hits.length) {
    return `<div class="text-xs text-muted" style="padding:8px;">No INDB match for "${escapeHTML(q)}". You can use <strong>Get AI estimate</strong> below or publish as <strong>Not available</strong>.</div>`;
  }
  return hits.map((e) => {
    const kcal = e.per100g.energy_kcal != null ? `${Math.round(e.per100g.energy_kcal)} kcal/100g` : "kcal N/A";
    const unitInfo = e.gPerUnit ? ` · ~${e.gPerUnit} g/${escapeHTML(e.servingUnit || "unit")}` : "";
    const active = _menuDraft && _menuDraft.indbCode === e.code;
    return `
      <button type="button" class="indb-option ${active ? "active" : ""}" onclick="selectINDBDish('${escapeHTML(e.code)}')">
        <span class="indb-name">${escapeHTML(e.name)} ${e.isCustom ? '<span class="badge badge-blue">CSV</span>' : ""}</span>
        <span class="indb-meta">${escapeHTML(e.code)} · ${kcal}${unitInfo}</span>
      </button>
    `;
  }).join("");
}

function selectINDBDish(code) {
  syncMenuDraftFromDOM();
  const entry = getINDBByCode(code);
  if (!entry || !_menuDraft) return;
  _menuDraft.indbCode = entry.code;
  _menuDraft.nutritionSource = "indb";
  _menuDraft.aiPer100g = null;
  _menuDraft.aiIngredients = [];
  _menuDraft.aiNotes = "";
  _menuDraft.aiError = "";
  if (!_menuDraft.name.trim()) _menuDraft.name = entry.name.split(" (")[0];
  if (_menuDraft.unit === "pcs" && entry.gPerUnit && !_menuDraft.gramsPerPiece) {
    _menuDraft.gramsPerPiece = entry.gPerUnit;
  }
  showToast(`Matched INDB: ${entry.code}`, "success");
  renderMenuItemWizard();
}

function clearINDBSelection() {
  syncMenuDraftFromDOM();
  if (!_menuDraft) return;
  _menuDraft.indbCode = null;
  if (_menuDraft.nutritionSource === "indb") _menuDraft.nutritionSource = "missing";
  renderMenuItemWizard();
}

async function triggerOwnerAIEstimate() {
  syncMenuDraftFromDOM();
  if (!_menuDraft) return;
  const dishName = _menuDraft.name.trim();
  if (!dishName) {
    showToast("Enter the food item name first.", "error");
    return;
  }
  if (_menuDraft.indbCode) {
    showToast("This dish is already linked to INDB. Clear INDB link first if you want an AI estimate.", "info");
    return;
  }
  const conv = convertServingToGrams(_menuDraft.servingWeight, _menuDraft.unit, {
    mlDensity: _menuDraft.mlDensity,
    gramsPerPiece: _menuDraft.gramsPerPiece
  });
  if (conv.grams <= 0) {
    showToast("Enter a valid serving weight first.", "error");
    return;
  }
  _menuDraft.aiLoading = true;
  _menuDraft.aiError = "";
  renderMenuItemWizard();
  try {
    const res = await requestAINutritionEstimate({
      dishName,
      servingGrams: conv.grams,
      category: _menuDraft.veg ? "veg" : "non-veg",
      description: _menuDraft.desc.trim()
    });
    _menuDraft.nutritionSource = "ai";
    _menuDraft.aiPer100g = res.per100g || null;
    _menuDraft.aiIngredients = Array.isArray(res.ingredients) ? res.ingredients : [];
    _menuDraft.aiNotes = res.notes || "AI estimate based on typical ingredients.";
    _menuDraft.aiError = "";
    showToast("Server AI estimate ready — please review values before publishing.", "success");
  } catch (err) {
    _menuDraft.aiError = err.message || "AI estimate server unavailable. No values were invented.";
    _menuDraft.nutritionSource = "missing";
    _menuDraft.aiPer100g = null;
    _menuDraft.aiIngredients = [];
    showToast("AI estimate unavailable (no fake numbers added).", "error");
  } finally {
    _menuDraft.aiLoading = false;
    renderMenuItemWizard();
  }
}

function goMenuWizardStep(nextStep) {
  if (nextStep === 2) {
    syncMenuDraftFromDOM();
    if (!_menuDraft.name.trim()) {
      showToast("Please enter a food item name.", "error");
      return;
    }
    if (!(_menuDraft.servingWeight > 0)) {
      showToast("Please enter a valid serving weight.", "error");
      return;
    }
  }
  _menuDraft.step = nextStep;
  renderMenuItemWizard();
}

function renderMenuItemWizard() {
  const slot = OState.meal;
  const d = _menuDraft;
  if (!d) return;
  const indb = d.indbCode ? getINDBByCode(d.indbCode) : null;
  const conv = convertServingToGrams(d.servingWeight, d.unit, {
    mlDensity: d.mlDensity,
    gramsPerPiece: d.gramsPerPiece,
    indbGPerUnit: indb ? indb.gPerUnit : null,
    servingUnitLabel: indb ? indb.servingUnit : "piece"
  });
  const isEdit = d.editIdx !== null;
  const title = `${isEdit ? "Edit" : "Add"} ${slot} item (${d.step}/2)`;
  const stepper = `
    <div class="stepper">
      <div class="step-dot ${d.step === 1 ? "active" : "done"}"></div>
      <div class="step-dot ${d.step === 2 ? "active" : ""}"></div>
    </div>
  `;

  if (d.step === 1) {
    const body = `
      ${stepper}
      <div class="card-soft mb-2">
        <div class="flex-between mb-1">
          <strong class="text-sm">📊 1. Pick Dish from INDB (1,014 Indian recipes)</strong>
          ${d.indbCode ? `<button type="button" class="text-xs text-red" style="background:none;border:none;cursor:pointer;" onclick="clearINDBSelection()">Clear</button>` : ""}
        </div>
        ${d.indbCode && indb ? `
          <div class="notice notice-ok text-xs mb-1">
            ✓ Linked to <strong>${escapeHTML(indb.code)} — ${escapeHTML(indb.name)}</strong>
            ${indb.gPerUnit ? `<br/>INDB unit reference: <strong>${indb.gPerUnit} g</strong> per ${escapeHTML(indb.servingUnit || "unit")}` : ""}
          </div>
        ` : d.nutritionSource === "ai" ? `
          <div class="notice notice-info text-xs mb-1">🤖 Using server-side <strong>AI estimate</strong> for this dish (not in INDB).</div>
        ` : `
          <div class="text-xs text-muted mb-1">Primary source: official Indian Nutrient Databank (INDB). Vitamin B12 is not in INDB so it shows "Not available".</div>
        `}
        <input id="miIndbSearch" class="input" type="search" value="${escapeHTML(d.indbQuery)}" placeholder="Search dish (e.g. dal, chapati, poha, paneer, biryani)..." oninput="filterINDBPicker(this.value)" />
        <div id="miIndbList" class="indb-results-list mt-1">${renderINDBPickerRows(d.indbQuery)}</div>

        ${!d.indbCode ? `
          <div class="divider" style="margin:10px 0;"></div>
          <div class="text-xs text-muted mb-1">Only if your dish is <strong>not in INDB</strong>: call the server function (no API key in browser).</div>
          <button type="button" class="btn btn-secondary btn-sm btn-block" ${d.aiLoading ? "disabled" : ""} onclick="triggerOwnerAIEstimate()">
            ${d.aiLoading ? "⏳ Contacting AI server..." : "🤖 Dish not in INDB? Get AI estimate"}
          </button>
          ${d.aiError ? `<div class="notice notice-warn text-xs mt-1">${escapeHTML(d.aiError)}</div>` : ""}
          ${d.nutritionSource === "ai" && d.aiNotes ? `<div class="text-xs text-muted mt-1">Note: ${escapeHTML(d.aiNotes)}</div>` : ""}
        ` : ""}
      </div>

      <div class="field"><label>Food item name</label><input id="miName" class="input" value="${escapeHTML(d.name)}" placeholder="e.g. Steamed Rice" required /></div>
      <div class="field"><label>Description</label><input id="miDesc" class="input" value="${escapeHTML(d.desc)}" placeholder="Short description" /></div>
      <div class="form-2col">
        <div class="field"><label>Price (₹)</label><input id="miPrice" class="input" type="number" inputmode="numeric" min="0" value="${d.price}" required /></div>
        <div class="field"><label>Type</label><select id="miVeg" class="select"><option value="true" ${d.veg ? "selected" : ""}>Veg</option><option value="false" ${!d.veg ? "selected" : ""}>Non-Veg</option></select></div>
      </div>

      <div class="form-2col">
        <div class="field"><label>Weight / serving</label><input id="miWeight" class="input" type="number" step="0.5" inputmode="decimal" min="0.5" value="${d.servingWeight}" oninput="updateMenuConversionPreview()" required /></div>
        <div class="field"><label>Unit</label>
          <select id="miUnit" class="select" onchange="updateMenuConversionPreview()">
            <option value="g" ${d.unit === "g" ? "selected" : ""}>grams (g)</option>
            <option value="ml" ${d.unit === "ml" ? "selected" : ""}>ml</option>
            <option value="pcs" ${d.unit === "pcs" ? "selected" : ""}>pieces (pcs)</option>
          </select>
        </div>
      </div>
      <div id="miDensityWrap" class="field ${d.unit === "ml" ? "" : "hidden"}">
        <label class="text-xs">Density for ml → g conversion (g/ml, default 1.0)</label>
        <input id="miDensity" class="input" type="number" step="0.01" inputmode="decimal" min="0.5" max="1.6" value="${d.mlDensity || 1.0}" oninput="updateMenuConversionPreview()" />
      </div>
      <div id="miGPerPcWrap" class="field ${d.unit === "pcs" ? "" : "hidden"}">
        <label class="text-xs">Grams per piece (leave blank to use ${indb && indb.gPerUnit ? `INDB ${indb.gPerUnit} g` : "default 50 g"})</label>
        <input id="miGPerPc" class="input" type="number" step="0.1" inputmode="decimal" min="1" max="1000" value="${d.gramsPerPiece}" placeholder="${indb && indb.gPerUnit ? indb.gPerUnit : "50"}" oninput="updateMenuConversionPreview()" />
      </div>
      <div id="miConvReadout" class="notice notice-info text-xs mb-2">📐 <strong>Gram conversion used:</strong> ${escapeHTML(conv.formula)}</div>

      <div class="card-soft mb-2">
        <div class="field" style="margin-bottom:8px;">
          <label><strong>Extra helping / extra sabji</strong></label>
          <select id="miExtraHelping" class="select">
            <option value="free" ${d.extraHelping === "free" ? "selected" : ""}>✓ Free</option>
            <option value="paid" ${d.extraHelping === "paid" ? "selected" : ""}>₹ Paid</option>
            <option value="unavailable" ${d.extraHelping === "unavailable" ? "selected" : ""}>✕ Not available</option>
          </select>
        </div>
        <div class="field" style="margin-bottom:0;"><label class="text-xs text-muted">Note (optional)</label><input id="miSabjiNote" class="input" value="${escapeHTML(d.extraSabjiNote)}" placeholder="e.g. 1 extra bowl free, or ₹15 extra" /></div>
      </div>

      <div class="form-2col">
        <div class="field"><label>Total prepared (${escapeHTML(d.unit)})</label><input id="miPrep" class="input" type="number" inputmode="numeric" value="${d.qtyPrepared}" required /></div>
        <div class="field"><label>Remaining now (${escapeHTML(d.unit)})</label><input id="miRem" class="input" type="number" inputmode="numeric" value="${d.qtyRemaining}" required /></div>
      </div>
      <label class="check-row"><input id="miJain" type="checkbox" ${d.jain ? "checked" : ""} /> 🕊️ Jain option available</label>
      <div class="field">
        <label>Allergens present</label>
        <div class="chip-row">
          ${ALLERGEN_OPTIONS.filter((a) => a.id !== "jain").map((a) => `<label class="chip-btn" style="font-size:0.85rem;"><input type="checkbox" class="miAll" value="${a.id}" ${d.allergens.includes(a.id) ? "checked" : ""} /> ${a.icon} ${a.label}</label>`).join("")}
        </div>
      </div>
    `;
    const footer = `
      <button type="button" class="btn btn-secondary" onclick="closeSheet('itemSheet')">${t("back")}</button>
      <button type="button" class="btn btn-primary" style="flex:1;" onclick="goMenuWizardStep(2)">Review Nutrition →</button>
    `;
    openSheet({ id: "itemSheet", title, bodyHTML: body, footerHTML: footer, onBack: () => closeSheet("itemSheet") });
    return;
  }

  // Step 2: Review calculated values BEFORE publishing!
  const previewItem = {
    servingWeight: d.servingWeight,
    unit: d.unit,
    mlDensity: d.unit === "ml" ? d.mlDensity : null,
    gramsPerPiece: d.unit === "pcs" && d.gramsPerPiece ? Number(d.gramsPerPiece) : null,
    indbCode: d.nutritionSource === "indb" ? d.indbCode : null,
    nutritionSource: d.nutritionSource,
    aiPer100g: d.nutritionSource === "ai" ? d.aiPer100g : null,
    aiIngredients: d.nutritionSource === "ai" ? d.aiIngredients : []
  };
  const nut = computeItemNutrition(previewItem);
  const body = `
    ${stepper}
    <div class="card-soft mb-2">
      <div class="flex-between flex-wrap">
        <strong>${d.veg ? "🌱" : "🍗"} ${escapeHTML(d.name)}</strong>
        <strong>${d.price > 0 ? money(d.price) : "Included"}</strong>
      </div>
      <div class="text-xs text-muted mt-1">📐 <strong>Conversion:</strong> ${escapeHTML(nut.conversionFormula)}</div>
      <div class="badge-row mt-1">
        ${renderNutritionSourceBadge(nut.source, nut.sourceLabel)}
        ${renderExtraHelpingBadge({ extraHelping: d.extraHelping, extraSabjiNote: d.extraSabjiNote })}
        ${d.jain ? `<span class="badge badge-veg">🕊️ Jain</span>` : ""}
      </div>
    </div>

    ${nut.source === "missing" ? `<div class="notice notice-warn text-xs mb-2">⚠️ No nutrition table row or AI estimate is linked. Missing values will honestly display as <strong>Not available</strong> (never 0), and meal totals will be marked <strong>Incomplete</strong>.</div>` : ""}
    ${nut.source === "ai" ? `
      <div class="notice notice-info text-xs mb-2">
        🤖 <strong>AI estimate</strong> — ${escapeHTML(d.aiNotes || "Estimated from dish name and weight.")}
        ${nut.ingredients.length ? `<br/><strong>Ingredients (per 100 g):</strong> ${nut.ingredients.map((g) => `${escapeHTML(g.name)} (${g.approxGramsPer100g ?? "?"}g)`).join(", ")}` : ""}
      </div>
    ` : ""}

    ${renderNutritionGridHTML(nut.values, {}, {
      title: `Review values per serving (${nut.grams} g)`,
      isIncomplete: nut.isIncomplete,
      missingNutrients: _missingNutrientLabels(nut.missingKeys)
    })}
    <p class="text-xs text-muted mt-2">Formula: Nutrient = value per 100 g × ${nut.grams} g ÷ 100. Missing cells stay "Not available".</p>
  `;
  const footer = `
    <button type="button" class="btn btn-secondary" onclick="goMenuWizardStep(1)">${t("back")}</button>
    <button type="button" class="btn btn-success" style="flex:1;" onclick="publishMenuItemFromDraft()">${isEdit ? "✓ Save Changes" : `✓ Publish to ${slot}`}</button>
  `;
  openSheet({ id: "itemSheet", title, bodyHTML: body, footerHTML: footer, onBack: () => goMenuWizardStep(1) });
}

function publishMenuItemFromDraft() {
  if (!_menuDraft) return;
  const d = _menuDraft;
  const m = getMess();
  const slot = OState.meal;
  m.menu[slot] = m.menu[slot] || [];
  const itemObj = {
    id: d.id || "it-" + Date.now().toString(36),
    name: d.name.trim(),
    desc: d.desc.trim(),
    price: Number(d.price) || 0,
    veg: Boolean(d.veg),
    servingWeight: Number(d.servingWeight) || 1,
    unit: d.unit,
    mlDensity: d.unit === "ml" ? (Number(d.mlDensity) || 1.0) : null,
    gramsPerPiece: d.unit === "pcs" && d.gramsPerPiece ? Number(d.gramsPerPiece) : null,
    indbCode: d.nutritionSource === "indb" ? d.indbCode : null,
    nutritionSource: d.nutritionSource,
    aiPer100g: d.nutritionSource === "ai" ? d.aiPer100g : null,
    aiIngredients: d.nutritionSource === "ai" ? d.aiIngredients : [],
    aiNotes: d.nutritionSource === "ai" ? d.aiNotes : "",
    extraHelping: d.extraHelping || "unavailable",
    extraSabjiFree: d.extraHelping === "free",
    extraSabjiNote: d.extraSabjiNote.trim(),
    qtyPrepared: Number(d.qtyPrepared) || 0,
    qtyRemaining: Number(d.qtyRemaining) || 0,
    available: d.available !== false,
    jain: Boolean(d.jain),
    allergens: [...d.allergens]
  };
  if (d.editIdx !== null && m.menu[slot][d.editIdx]) {
    m.menu[slot][d.editIdx] = itemObj;
  } else {
    m.menu[slot].push(itemObj);
  }
  m.menuLastUpdated = new Date().toISOString();
  DB.saveMess(m);
  DB.addNotification(m.id, `Menu updated: ${m.name}`, `${d.editIdx !== null ? "Updated" : "Added"} ${itemObj.name} in ${slot}.`);
  _menuDraft = null;
  closeSheet("itemSheet");
  showToast(d.editIdx !== null ? "Item updated!" : "Item published!", "success");
  renderOMenu(m);
}

function renderOwnerPollsHTML(m) {
  const polls = DB.getPolls(m.id);
  return `
    <button class="btn btn-primary btn-block" onclick="openNewPollSheet()">+ Create Next Week Poll</button>
    <div class="stack-sm">
      ${polls.map((p) => {
        const total = p.options.reduce((s, o) => s + o.votes, 0) || 1;
        return `
          <div class="card">
            <h3>${escapeHTML(p.title)}</h3>
            <p class="text-xs text-muted mb-1">${p.voters.length} vote(s)</p>
            ${p.options.map((o) => `
              <div class="mb-1">
                <div class="flex-between text-sm"><span>${escapeHTML(o.label)}</span><strong>${o.votes} (${Math.round((o.votes / total) * 100)}%)</strong></div>
                <div class="bar-bg"><div class="bar-fill" style="width:${Math.round((o.votes / total) * 100)}%"></div></div>
              </div>
            `).join("")}
          </div>
        `;
      }).join("") || `<div class="empty-state"><p>No polls yet.</p></div>`}
    </div>
  `;
}

function openNewPollSheet() {
  openSheet({
    id: "pollSheet",
    title: "New Menu Poll",
    onBack: () => closeSheet("pollSheet"),
    bodyHTML: `
      <form onsubmit="submitNewPoll(event)">
        <div class="field"><label>Question</label><input id="plTitle" class="input" placeholder="e.g. Sunday Special Lunch" required /></div>
        <div class="field"><label>Option 1</label><input id="pl1" class="input" required /></div>
        <div class="field"><label>Option 2</label><input id="pl2" class="input" required /></div>
        <div class="field"><label>Option 3 (optional)</label><input id="pl3" class="input" /></div>
        <button type="submit" class="btn btn-primary btn-block">Publish Poll</button>
      </form>
    `
  });
}
function submitNewPoll(e) {
  e.preventDefault();
  const opts = [document.getElementById("pl1").value.trim(), document.getElementById("pl2").value.trim(), document.getElementById("pl3").value.trim()]
    .filter(Boolean)
    .map((label, i) => ({ id: "o" + i, label, votes: 0 }));
  DB.createPoll({ messId: OState.messId, title: document.getElementById("plTitle").value.trim(), options: opts });
  closeSheet("pollSheet");
  showToast("Poll published to students!", "success");
  renderOMenu(getMess());
}

// ==========================================================================
// 3. BOOKINGS (QR Pass Scanner / Short-code, Booking List, Meal Pauses)
// ==========================================================================
function renderOBookings(m) {
  const bookings = DB.getBookings().filter((b) => b.messId === m.id);
  const pauses = DB.getPauses({ messId: m.id });
  document.getElementById("o-screen-bookings").innerHTML = `
    <h2>🎟️ Bookings &amp; QR Pass</h2>
    <div class="subtab-bar">
      <button class="subtab-btn ${OState.bookingTab === "qr" ? "active" : ""}" onclick="OState.bookingTab='qr';renderOBookings(getMess())">📷 Check QR Pass</button>
      <button class="subtab-btn ${OState.bookingTab === "list" ? "active" : ""}" onclick="OState.bookingTab='list';renderOBookings(getMess())">Bookings (${bookings.length})</button>
      <button class="subtab-btn ${OState.bookingTab === "pauses" ? "active" : ""}" onclick="OState.bookingTab='pauses';renderOBookings(getMess())">Pauses (${pauses.length})</button>
    </div>

    ${OState.bookingTab === "qr" ? `
      <div class="card">
        <h3>Verify Single-Use Meal Pass</h3>
        <p class="text-sm text-muted mt-1 mb-2">Type the student's short code (e.g. <strong>MF-7392</strong>) if camera scanning is not available. Each pass works only once.</p>
        <form class="stack-sm" onsubmit="verifyPassManual(event)">
          <input id="qrManualInput" class="input" placeholder="MF-XXXX" autocapitalize="characters" required />
          <button type="submit" class="btn btn-primary btn-block">✓ Verify &amp; Mark Meal Used</button>
        </form>
        <button class="btn btn-secondary btn-block mt-1" onclick="tryCameraScan()">📷 Try Camera QR Scan</button>
        <div id="qrScanResult" class="mt-2"></div>
      </div>
    ` : OState.bookingTab === "list" ? `
      <div class="chip-row mb-1">
        ${[["all", "All"], ["dine-in", "🪑 Dine-In"], ["takeaway", "🥡 Takeaway"], ["delivery", "🛵 Delivery"]].map(([id, lbl]) => `
          <button class="chip-btn ${OState.bookingModeFilter === id ? "active" : ""}" onclick="OState.bookingModeFilter='${id}';renderOBookings(getMess())">${lbl}</button>
        `).join("")}
      </div>
      <div class="stack-sm">
        ${bookings.filter((b) => OState.bookingModeFilter === "all" || (b.orderMode || "dine-in") === OState.bookingModeFilter).map((b) => `
          <div class="card">
            <div class="flex-between">
              <strong>${escapeHTML(b.studentName)}</strong>
              <span class="badge ${b.status === "completed" ? "badge-veg" : b.status === "cancelled" ? "badge-nonveg" : "badge-accent"}">${escapeHTML(b.status)}</span>
            </div>
            <div class="badge-row mt-1">
              <span class="badge ${b.orderMode === "delivery" ? "badge-blue" : b.orderMode === "takeaway" ? "badge-both" : "badge-muted"}">${getServiceModeMeta(b.orderMode || "dine-in").icon} ${escapeHTML(getServiceModeMeta(b.orderMode || "dine-in").label)}</span>
              <span class="badge ${b.paymentStatus === "paid" ? "badge-veg" : "badge-muted"}">${b.paymentStatus === "paid" ? "💳 Paid Online" : (b.paymentMethod === "cod" ? "💵 COD" : "💵 Pay at Mess")}</span>
            </div>
            <div class="text-sm text-muted mt-1">${escapeHTML(b.mealType)} · ${escapeHTML(b.date)} · Code: <strong>${escapeHTML(b.passCode)}</strong> · ${money(b.amount)}</div>
            ${b.orderMode === "delivery" && b.deliveryAddress ? `<div class="text-xs text-muted mt-1">📍 Deliver to: ${escapeHTML(b.deliveryAddress)}</div>` : ""}
            ${b.status === "confirmed" ? `
              <div class="btn-row mt-1">
                <button class="btn btn-success btn-sm" onclick="DB.updateBookingStatus('${b.id}','completed').then(()=>{showToast('Marked completed! Student can now review.','success');renderOBookings(getMess());}).catch(e=>showToast(e.message,'error'))">Mark Completed</button>
                <button class="btn btn-danger btn-sm" onclick="DB.updateBookingStatus('${b.id}','cancelled').then(()=>renderOBookings(getMess())).catch(e=>showToast(e.message,'error'))">Cancel</button>
              </div>
            ` : ""}
          </div>
        `).join("") || `<div class="empty-state"><p>No bookings for this mode yet.</p></div>`}
      </div>
    ` : `
      <div class="stack-sm">
        ${pauses.map((p) => `
          <div class="card">
            <div class="flex-between">
              <strong>${escapeHTML(p.studentName)}</strong>
              <span class="badge ${p.status === "approved" ? "badge-veg" : p.status === "rejected" ? "badge-nonveg" : "badge-both"}">${escapeHTML(p.status)}</span>
            </div>
            <div class="text-sm text-muted mt-1">${escapeHTML(p.fromDate)} → ${escapeHTML(p.toDate)} (${p.days}d) · Benefit: ${escapeHTML(p.benefit)}</div>
            ${p.status === "pending" ? `
              <div class="btn-row mt-1">
                <button class="btn btn-success btn-sm" onclick="DB.setPauseStatus('${p.id}','approved');renderOBookings(getMess())">Approve</button>
                <button class="btn btn-danger btn-sm" onclick="DB.setPauseStatus('${p.id}','rejected');renderOBookings(getMess())">Reject</button>
              </div>
            ` : ""}
          </div>
        `).join("") || `<div class="empty-state"><p>No meal pause requests.</p></div>`}
      </div>
    `}
  `;
}

async function verifyPassManual(e) {
  e.preventDefault();
  const code = document.getElementById("qrManualInput").value.trim();
  const out = document.getElementById("qrScanResult");
  try {
    const b = await DB.redeemPassCode(code, OState.messId);
    out.innerHTML = `<div class="notice notice-ok">✓ <strong>Valid!</strong> Redeemed for <strong>${escapeHTML(b.studentName)}</strong> (${escapeHTML(b.mealType)}). Student can now submit a review.</div>`;
    showToast("Meal pass verified & marked used!", "success");
  } catch (err) {
    out.innerHTML = `<div class="notice notice-err">✕ ${escapeHTML(err.message)}</div>`;
    showToast(err.message, "error");
  }
}

function tryCameraScan() {
  if (!("BarcodeDetector" in window)) {
    showToast("Camera QR scan isn't supported on this browser. Please type the short code above.", "info");
    return;
  }
  showToast("Camera QR scanner ready — point at student QR (or type short code).", "info");
}

// ==========================================================================
// 4. SURPLUS FOOD TO NGOs
// ==========================================================================
function renderOSurplus(m) {
  const impact = DB.getImpactStats(m.id);
  const mine = DB.getSurplusListings().filter((s) => s.messId === m.id);
  document.getElementById("o-screen-surplus").innerHTML = `
    <h2>♻️ Surplus Food to NGOs</h2>
    <div class="notice notice-warn text-sm">⚠️ ${t("fssai_surplus_note")}</div>

    <div class="impact-card">
      <div class="grid-2">
        <div class="stat-box"><div class="s-val text-green">${impact.kg} kg</div><div class="s-lbl">Your food saved</div></div>
        <div class="stat-box"><div class="s-val text-accent">${impact.servings}</div><div class="s-lbl">Servings donated</div></div>
      </div>
      <p class="text-xs text-muted mt-1">Counted only for Collected listings.</p>
    </div>

    <button class="btn btn-primary btn-block" onclick="openSurplusFormSheet()">+ List Fresh Surplus Food</button>

    <div class="stack-sm">
      ${mine.map((s) => `
        <div class="card">
          <div class="flex-between flex-wrap">
            <strong>${escapeHTML(s.foodItems)}</strong>
            <span class="badge ${s.status === "collected" ? "badge-veg" : s.status === "claimed" ? "badge-blue" : s.status === "expired" ? "badge-nonveg" : "badge-accent"}">${escapeHTML(s.status)}</span>
          </div>
          <div class="text-sm text-muted mt-1">${s.quantity} ${escapeHTML(s.unit)} (~${s.servingsEstimate} servings) · ${s.vegType === "veg" ? "Veg" : "Non-Veg"}</div>
          <div class="text-xs text-muted">Cooked: ${escapeHTML(s.cookedAt)} · Safe till: ${new Date(s.safeTillISO).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</div>
          ${s.claimedByNgoName ? `<div class="text-xs text-green mt-1">🤝 NGO: <strong>${escapeHTML(s.claimedByNgoName)}</strong></div>` : ""}
          ${s.pickupConditionNote ? `<div class="text-xs text-muted mt-1">Pickup check: ${escapeHTML(s.pickupConditionNote)}</div>` : ""}
        </div>
      `).join("") || `<div class="empty-state"><p>No surplus listings yet.</p></div>`}
    </div>
  `;
}

function openSurplusFormSheet() {
  const m = getMess();
  openSheet({
    id: "surplusSheet",
    title: "Offer Surplus Food to NGOs",
    onBack: () => closeSheet("surplusSheet"),
    bodyHTML: `
      <form onsubmit="submitSurplus(event)">
        <div class="field"><label>Food items</label><input id="sfItems" class="input" placeholder="e.g. Rice & Dal (untouched)" required /></div>
        <div class="form-2col">
          <div class="field"><label>Quantity</label><input id="sfQty" class="input" type="number" step="0.5" inputmode="decimal" value="5" required /></div>
          <div class="field"><label>Unit</label><select id="sfUnit" class="select"><option value="kg">kg</option><option value="servings">servings</option></select></div>
        </div>
        <div class="form-2col">
          <div class="field"><label>Veg / Non-Veg</label><select id="sfVeg" class="select"><option value="veg">Veg</option><option value="non-veg">Non-Veg</option></select></div>
          <div class="field"><label>Cooked time</label><input id="sfCooked" class="input" type="time" value="${nowTimeHHMM()}" required /></div>
        </div>
        <div class="field"><label>Safe to collect for (hours from now)</label>
          <select id="sfHours" class="select"><option value="1">1 hour</option><option value="2">2 hours</option><option value="3" selected>3 hours</option><option value="4">4 hours</option></select>
        </div>
        <div class="field"><label>Pickup address</label><input id="sfAddr" class="input" value="${escapeHTML(m.address)}" required /></div>
        <div class="field"><label>Photo (optional)</label><input id="sfPhoto" class="input" type="file" accept="image/*" capture="environment" /></div>
        <label class="check-row"><input id="sfSafe" type="checkbox" required /> <span>I confirm this is <strong>untouched leftover food</strong> (never plate waste), properly stored and safe.</span></label>
        <p class="text-xs text-muted mb-2">${t("fssai_surplus_note")}</p>
        <button type="submit" class="btn btn-success btn-block">Publish for Approved NGOs</button>
      </form>
    `
  });
}

async function submitSurplus(e) {
  e.preventDefault();
  const m = getMess();
  const qty = Number(document.getElementById("sfQty").value) || 5;
  const unit = document.getElementById("sfUnit").value;
  const hrs = Number(document.getElementById("sfHours").value) || 3;
  let photo = "";
  const f = document.getElementById("sfPhoto").files[0];
  if (f) {
    try {
      const compressed = await compressImageFile(f, 520, 0.6);
      photo = DB.isCloudEnabled() ? await DB.uploadPhoto(compressed, "surplus") : compressed;
    } catch (err) {
      showToast("Photo upload skipped: " + err.message, "info");
    }
  }
  try {
    await DB.addSurplus({
      messId: m.id,
      messName: m.name,
      foodItems: document.getElementById("sfItems").value.trim(),
      quantity: qty,
      unit,
      servingsEstimate: unit === "kg" ? Math.round(qty * 3) : Math.round(qty),
      vegType: document.getElementById("sfVeg").value,
      cookedAt: document.getElementById("sfCooked").value,
      safeTillISO: new Date(Date.now() + hrs * 3600000).toISOString(),
      pickupAddress: document.getElementById("sfAddr").value.trim(),
      photo,
      safetyConfirmed: true
    });
    closeSheet("surplusSheet");
    showToast("Surplus listed! Approved NGOs can now claim it.", "success");
    renderOSurplus(m);
  } catch (err) {
    showToast(err.message, "error");
  }
}

// ==========================================================================
// 5. PROFILE (Details, Timings, Pricing, Hygiene/FSSAI, Reviews, Offers)
// ==========================================================================
function renderOProfile(m) {
  const tab = OState.profileTab;
  let inner = "";
  if (tab === "details") {
    inner = `
      <form class="card" onsubmit="saveODetails(event)">
        <div class="field"><label>Mess name</label><input id="odName" class="input" value="${escapeHTML(m.name)}" required /></div>
        <div class="field"><label>Category</label>
          <select id="odCat" class="select">
            <option value="veg" ${m.category === "veg" ? "selected" : ""}>Pure Veg</option>
            <option value="non-veg" ${m.category === "non-veg" ? "selected" : ""}>Non-Veg</option>
            <option value="both" ${m.category === "both" ? "selected" : ""}>Both</option>
          </select>
        </div>
        <div class="field"><label>Phone</label><input id="odPhone" class="input" type="tel" inputmode="tel" value="${escapeHTML(m.contactPhone)}" required /></div>
        <div class="field"><label>Address</label><input id="odAddr" class="input" value="${escapeHTML(m.address)}" required /></div>
        <div class="field"><label>Service Portals Offered</label>
          <div class="chip-row">
            ${SERVICE_MODES.map((sm) => `
              <label class="chip-btn" style="font-size:0.85rem;">
                <input type="checkbox" class="odMode" value="${sm.id}" ${(m.serviceModes || ["dine-in"]).includes(sm.id) ? "checked" : ""} /> ${sm.icon} ${sm.label}
              </label>
            `).join("")}
          </div>
        </div>
        <div class="form-2col">
          <div class="field"><label>Delivery fee (₹)</label><input id="odDelFee" class="input" type="number" inputmode="numeric" min="0" value="${m.deliveryFee || 0}" /></div>
          <div class="field"><label>Delivery time (min)</label><input id="odDelMin" class="input" type="number" inputmode="numeric" min="0" value="${m.deliveryTimeMin || 30}" /></div>
        </div>
        <div class="field"><label>Takeaway prep time (min)</label><input id="odPrepMin" class="input" type="number" inputmode="numeric" min="0" value="${m.takeawayPrepMin || 10}" /></div>
        <div class="field"><label>Description</label><textarea id="odDesc" class="textarea">${escapeHTML(m.description)}</textarea></div>
        <button type="submit" class="btn btn-primary btn-block">Save Profile</button>
      </form>
      <div class="btn-row">
        <button class="btn btn-danger btn-sm" onclick="deleteCurrentMess()">Delete Listing</button>
        <button class="btn btn-secondary btn-sm" onclick="logoutAll()">${t("nav_logout")}</button>
      </div>
    `;
  } else if (tab === "timings") {
    const tm = m.timings;
    inner = `
      <form class="card" onsubmit="saveOTimings(event)">
        <div class="form-2col">
          <div class="field"><label>Open time</label><input id="otOpen" class="input" type="time" value="${tm.open}" required /></div>
          <div class="field"><label>Close time</label><input id="otClose" class="input" type="time" value="${tm.close}" required /></div>
          <div class="field"><label>Breakfast start</label><input id="otBS" class="input" type="time" value="${tm.breakfast.start}" /></div>
          <div class="field"><label>Breakfast end</label><input id="otBE" class="input" type="time" value="${tm.breakfast.end}" /></div>
          <div class="field"><label>Lunch start</label><input id="otLS" class="input" type="time" value="${tm.lunch.start}" /></div>
          <div class="field"><label>Lunch end</label><input id="otLE" class="input" type="time" value="${tm.lunch.end}" /></div>
          <div class="field"><label>Snacks start</label><input id="otSS" class="input" type="time" value="${tm.snacks.start}" /></div>
          <div class="field"><label>Snacks end</label><input id="otSE" class="input" type="time" value="${tm.snacks.end}" /></div>
          <div class="field"><label>Dinner start</label><input id="otDS" class="input" type="time" value="${tm.dinner.start}" /></div>
          <div class="field"><label>Dinner end</label><input id="otDE" class="input" type="time" value="${tm.dinner.end}" /></div>
        </div>
        <div class="field"><label>Weekly holiday</label>
          <select id="otHol" class="select">
            ${["None", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map((d) => `<option ${tm.weeklyHoliday === d ? "selected" : ""}>${d}</option>`).join("")}
          </select>
        </div>
        <label class="check-row"><input id="otTemp" type="checkbox" ${tm.tempClosed ? "checked" : ""} /> Temporarily closed right now</label>
        <div class="field"><label>Temp closure reason</label><input id="otReason" class="input" value="${escapeHTML(tm.tempCloseReason || "")}" placeholder="e.g. Festival break" /></div>
        <button type="submit" class="btn btn-primary btn-block">Save Timings</button>
      </form>
    `;
  } else if (tab === "pricing") {
    const p = m.pricing;
    inner = `
      <form class="card" onsubmit="saveOPricing(event)">
        <div class="form-2col">
          <div class="field"><label>Breakfast (₹)</label><input id="opB" class="input" type="number" inputmode="numeric" value="${p.breakfast}" required /></div>
          <div class="field"><label>Lunch (₹)</label><input id="opL" class="input" type="number" inputmode="numeric" value="${p.lunch}" required /></div>
          <div class="field"><label>Dinner (₹)</label><input id="opD" class="input" type="number" inputmode="numeric" value="${p.dinner}" required /></div>
          <div class="field"><label>Per plate (₹)</label><input id="opP" class="input" type="number" inputmode="numeric" value="${p.perPlate}" required /></div>
          <div class="field"><label>Weekly (₹)</label><input id="opW" class="input" type="number" inputmode="numeric" value="${p.weekly}" required /></div>
          <div class="field"><label>Monthly (₹)</label><input id="opM" class="input" type="number" inputmode="numeric" value="${p.monthly}" required /></div>
        </div>
        <button type="submit" class="btn btn-primary btn-block">Save Pricing</button>
      </form>
    `;
  } else if (tab === "hygiene") {
    inner = `
      <div class="card">
        <div class="flex-between flex-wrap mb-1">
          <h3>🛡️ Hygiene &amp; FSSAI</h3>
          <span class="badge ${m.fssaiStatus === "verified" ? "badge-veg" : "badge-both"}">
            ${m.fssaiStatus === "verified" ? t("fssai_admin_checked") : t("fssai_owner_provided")}
          </span>
        </div>
        <p class="text-xs text-muted mb-2">Shown to students as "owner-provided" unless Admin marks it checked.</p>
        <form onsubmit="saveOFssai(event)">
          <div class="field"><label>FSSAI registration / licence number</label><input id="ohFssai" class="input" inputmode="numeric" value="${escapeHTML(m.fssaiNumber || "")}" /></div>
          <button type="submit" class="btn btn-primary btn-block">Save FSSAI Number</button>
        </form>
        <div class="divider"></div>
        <h4>Kitchen Photos (with upload date)</h4>
        <label class="btn btn-secondary btn-block mt-1" style="cursor:pointer;">📷 Upload Kitchen Photo<input type="file" accept="image/*" capture="environment" class="hidden" onchange="uploadKitchenPhoto(event)" /></label>
        <div class="stack-sm mt-1">
          ${(m.kitchenPhotos || []).map((kp, i) => `
            <div>
              <img src="${escapeHTML(kp.url)}" alt="Kitchen" class="photo-preview" />
              <div class="flex-between text-xs text-muted mt-1"><span>Uploaded: ${escapeHTML(kp.date)}</span><button class="text-red" style="background:none;border:none;cursor:pointer;" onclick="deleteKitchenPhoto(${i})">Delete</button></div>
            </div>
          `).join("")}
        </div>
      </div>
    `;
  } else if (tab === "nutrition") {
    const customCount = typeof getCustomINDBRows === "function" ? getCustomINDBRows().length : 0;
    const baseCount = typeof INDB_META !== "undefined" ? INDB_META.count : 0;
    inner = `
      <div class="card">
        <h3>📊 Nutrition Table (INDB)</h3>
        <div class="grid-2 mt-1 mb-2">
          <div class="stat-box"><div class="s-val text-green">${baseCount}</div><div class="s-lbl">Official INDB dishes</div></div>
          <div class="stat-box"><div class="s-val text-accent">${customCount}</div><div class="s-lbl">Custom CSV rows</div></div>
        </div>
        <div class="notice notice-warn text-xs mb-2">
          <strong>Vitamin B12 note:</strong> Official <code>INDB.xlsx</code> does not include Vitamin B12, so it always displays as <strong>Not available</strong> (never 0) and marks totals <strong>Incomplete</strong>.<br/>
          <strong>Attribution:</strong> Vijayakumar et al. (2024), <em>Current Developments in Nutrition</em> / Anuvaad. Underlying sources include ICMR-NIN IFCT 2017/2004, UK CoFID 2021, USDA FDC.
        </div>
        <div class="field">
          <label>Import extra INDB CSV rows (saved locally)</label>
          <input id="indbCsvFile" class="input" type="file" accept=".csv,text/csv" onchange="handleOwnerINDBCSVUpload(event)" />
          <span class="hint">Required column: <code>food_name</code>. Optional: <code>food_code, energy_kcal, protein_g, carb_g, fat_g, fibre_g, vita_ug, vitc_mg, vitb12_ug, folate_ug, iron_mg, calcium_mg, zinc_mg, servings_unit, g_per_unit</code>.</span>
        </div>
        <p class="text-xs text-muted">To refresh the full dataset from <code>INDB.xlsx</code>, run <code>python scripts/import_indb.py</code> (see README).</p>
      </div>
    `;
  } else if (tab === "reviews") {
    inner = `<div class="stack-sm">${(m.reviews || []).map((r) => `
      <div class="card">
        <div class="flex-between"><strong>${escapeHTML(r.studentName)}</strong><span class="rating-pill">${r.rating}★</span></div>
        <p class="text-sm mt-1">${escapeHTML(r.comment)}</p>
        ${r.ownerReply ? `<div class="notice mt-1 text-xs"><strong>Your reply:</strong> ${escapeHTML(r.ownerReply)}</div>` : `
          <form class="btn-row mt-1" onsubmit="submitOwnerReply(event,'${r.id}')">
            <input id="rep_${r.id}" class="input" placeholder="Write reply..." required style="flex:1;" />
            <button type="submit" class="btn btn-primary btn-sm" style="flex:0 0 auto;">Reply</button>
          </form>
        `}
      </div>
    `).join("") || `<div class="empty-state"><p>No reviews yet.</p></div>`}</div>`;
  } else {
    inner = `
      <form class="card" onsubmit="addOffer(event)">
        <div class="form-2col">
          <div class="field"><label>Code</label><input id="ofCode" class="input" placeholder="HOSTEL10" required /></div>
          <div class="field"><label>Offer text</label><input id="ofDesc" class="input" placeholder="10% off monthly" required /></div>
        </div>
        <button type="submit" class="btn btn-primary btn-block">Add Offer</button>
      </form>
      <div class="stack-sm">
        ${(m.offers || []).map((o, i) => `
          <div class="card flex-between">
            <div><span class="badge badge-accent">${escapeHTML(o.code)}</span> <span class="text-sm">${escapeHTML(o.desc)}</span></div>
            <button class="btn btn-danger btn-sm" onclick="removeOffer(${i})">✕</button>
          </div>
        `).join("")}
      </div>
    `;
  }

  document.getElementById("o-screen-profile").innerHTML = `
    <h2>👤 Manage Mess</h2>
    <div class="subtab-bar">
      ${[["details", "Profile"], ["timings", "Timings"], ["pricing", "Pricing"], ["hygiene", "Hygiene"], ["nutrition", "Nutrition"], ["reviews", "Reviews"], ["offers", "Offers"]].map(([k, l]) => `
        <button class="subtab-btn ${tab === k ? "active" : ""}" onclick="OState.profileTab='${k}';renderOProfile(getMess())">${l}</button>
      `).join("")}
    </div>
    ${inner}
  `;
}

function saveODetails(e) {
  e.preventDefault();
  const m = getMess();
  m.name = document.getElementById("odName").value.trim();
  m.category = document.getElementById("odCat").value;
  m.contactPhone = document.getElementById("odPhone").value.trim();
  m.address = document.getElementById("odAddr").value.trim();
  const selModes = Array.from(document.querySelectorAll(".odMode:checked")).map((c) => c.value);
  m.serviceModes = selModes.length ? selModes : ["dine-in"];
  m.deliveryFee = Number(document.getElementById("odDelFee").value) || 0;
  m.deliveryTimeMin = Number(document.getElementById("odDelMin").value) || 0;
  m.takeawayPrepMin = Number(document.getElementById("odPrepMin").value) || 0;
  m.description = document.getElementById("odDesc").value.trim();
  DB.saveMess(m);
  showToast("Mess profile saved!", "success");
  renderOProfile(m);
}
function saveOTimings(e) {
  e.preventDefault();
  const m = getMess();
  m.timings = {
    open: document.getElementById("otOpen").value,
    close: document.getElementById("otClose").value,
    breakfast: { start: document.getElementById("otBS").value, end: document.getElementById("otBE").value },
    lunch: { start: document.getElementById("otLS").value, end: document.getElementById("otLE").value },
    snacks: { start: document.getElementById("otSS").value, end: document.getElementById("otSE").value },
    dinner: { start: document.getElementById("otDS").value, end: document.getElementById("otDE").value },
    weeklyHoliday: document.getElementById("otHol").value,
    tempClosed: document.getElementById("otTemp").checked,
    tempCloseReason: document.getElementById("otReason").value.trim()
  };
  DB.saveMess(m);
  showToast("Timings updated!", "success");
}
function saveOPricing(e) {
  e.preventDefault();
  const m = getMess();
  m.pricing = {
    breakfast: Number(document.getElementById("opB").value),
    lunch: Number(document.getElementById("opL").value),
    dinner: Number(document.getElementById("opD").value),
    perPlate: Number(document.getElementById("opP").value),
    weekly: Number(document.getElementById("opW").value),
    monthly: Number(document.getElementById("opM").value)
  };
  DB.saveMess(m);
  showToast("Pricing updated!", "success");
}
function saveOFssai(e) {
  e.preventDefault();
  const m = getMess();
  m.fssaiNumber = document.getElementById("ohFssai").value.trim();
  m.fssaiStatus = "owner-provided"; // Admin must re-check if owner changes number!
  DB.saveMess(m);
  showToast("Saved as owner-provided until Admin checks it.", "success");
  renderOProfile(m);
}
async function uploadKitchenPhoto(ev) {
  const f = ev.target.files && ev.target.files[0];
  if (!f) return;
  try {
    const compressed = await compressImageFile(f, 640, 0.65);
    const url = DB.isCloudEnabled() ? await DB.uploadPhoto(compressed, "kitchens") : compressed;
    const m = getMess();
    m.kitchenPhotos = m.kitchenPhotos || [];
    m.kitchenPhotos.unshift({ url, date: todayISO(), note: "Uploaded by owner" });
    DB.saveMess(m);
    showToast("Kitchen photo uploaded to Netlify Blobs!", "success");
    renderOProfile(m);
  } catch (err) { showToast(err.message, "error"); }
}
function deleteKitchenPhoto(i) {
  const m = getMess();
  m.kitchenPhotos.splice(i, 1);
  DB.saveMess(m);
  renderOProfile(m);
}
function submitOwnerReply(e, revId) {
  e.preventDefault();
  const txt = document.getElementById("rep_" + revId).value.trim();
  DB.replyToReview(OState.messId, revId, txt);
  showToast("Reply posted!", "success");
  renderOProfile(getMess());
}
function addOffer(e) {
  e.preventDefault();
  const m = getMess();
  m.offers = m.offers || [];
  m.offers.push({ code: document.getElementById("ofCode").value.trim().toUpperCase(), desc: document.getElementById("ofDesc").value.trim() });
  DB.saveMess(m);
  showToast("Offer added!", "success");
  renderOProfile(m);
}
function removeOffer(i) {
  const m = getMess();
  m.offers.splice(i, 1);
  DB.saveMess(m);
  renderOProfile(m);
}
function handleOwnerINDBCSVUpload(ev) {
  const file = ev.target.files && ev.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const n = importCustomINDBCSV(e.target.result);
      showToast(`Imported ${n} dish row(s) into your INDB picker!`, "success");
      renderOProfile(getMess());
    } catch (err) {
      showToast(err.message, "error");
    }
  };
  reader.readAsText(file);
}
function deleteCurrentMess() {
  if (!confirm("Delete this mess listing permanently?")) return;
  DB.deleteMess(OState.messId);
  const first = DB.getMesses()[0];
  OState.messId = first ? first.id : null;
  showToast("Listing deleted.", "info");
  renderOwnerApp();
}
