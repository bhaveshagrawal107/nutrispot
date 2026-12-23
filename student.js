// ==========================================================================
// MESSFINDER - STUDENT PORTAL (Mobile-first, 5-item bottom navigation)
// Screens: Home, Explore, Today, Saved, Profile
// All buttons work, forms validate, clear empty states & errors.
// ==========================================================================

const SState = {
  screen: "home",
  q: "",
  filters: {
    category: "all",      // all | veg | non-veg | both
    serviceMode: "all",   // all | dine-in | takeaway | delivery
    minPrice: 0,
    maxPrice: 150,
    maxMonthly: 5000,
    maxDist: 5,
    minRating: 0,
    meal: "all",          // all | breakfast | lunch | snacks | dinner
    openNow: false,
    hasOffers: false,
    maxWait: 99,
    excludeAllergens: [], // allergens student wants to avoid
    jainOnly: false,
    extraSabjiOnly: false
  },
  todayMeal: "lunch",
  todayTab: "menu",       // menu | vote
  savedTab: "passes",     // passes | favs | recent | subs
  battleIds: ["mess-01", "mess-03", "mess-05"],
  battlePref: "value",    // value | budget | rating | wait | distance
  weeklyMetric: "energy_kcal",
  smartPick: {
    step: 1,
    meal: "lunch",
    serviceMode: "all",
    diet: "all",
    budget: 85,
    extraSabjiOnly: false,
    dist: 1.5,
    rating: 0,
    maxWait: 99
  }
};

let _lastDeletedIntake = null;

function _missingNutrientLabels(keys) {
  return (keys || []).map((k) => {
    const f = NUTRIENT_FIELDS.find((x) => x.key === k);
    return f ? f.label : k;
  });
}

function _intakeToComputed(rec) {
  return computeItemNutrition({
    servingWeight: rec.servingWeight,
    unit: rec.unit,
    mlDensity: rec.mlDensity,
    gramsPerPiece: rec.gramsPerPiece,
    indbCode: rec.indbCode,
    nutritionSource: rec.nutritionSource || (rec.indbCode ? "indb" : "missing"),
    aiPer100g: rec.aiPer100g || null,
    aiIngredients: rec.aiIngredients || []
  });
}

function _intakeMultiplier(rec) {
  return Math.max(0.1, (Number(rec.servings) || 1) + (Number(rec.extraHelpings) || 0));
}

function getActiveStudent() {
  const u = DB.getCurrentUser();
  if (u && u.role === "student") return u;
  return null;
}

function getDemoOrActiveStudent() {
  return getActiveStudent() || DEMO_USERS.student;
}

document.addEventListener("DOMContentLoaded", () => {
  if (!enforcePortalLock("student")) return;
  const params = new URLSearchParams(window.location.search);
  if (params.get("screen")) SState.screen = params.get("screen");
  if (params.get("q")) SState.q = params.get("q");
  if (params.get("cat")) SState.filters.category = params.get("cat");
  if (params.get("mode")) SState.filters.serviceMode = params.get("mode");
  if (params.get("tag") === "jain") SState.filters.jainOnly = true;

  renderStudentApp();
  if (params.get("mess")) {
    openMessDetailSheet(params.get("mess"));
  }
});

window.addEventListener("messfinder:langchange", renderStudentApp);
window.addEventListener("nutrispot:synced", () => {
  if (!enforcePortalLock("student")) return;
  syncLockedPortalUI();
  renderStudentApp();
});

function goStudentScreen(screen) {
  SState.screen = screen;
  renderStudentApp();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function renderStudentApp() {
  ["home", "explore", "today", "saved", "profile"].forEach((s) => {
    const el = document.getElementById(`screen-${s}`);
    if (el) el.classList.toggle("hidden", s !== SState.screen);
  });
  document.querySelectorAll(".bnav-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.screen === SState.screen);
  });

  // Notification unread dot
  const hasUnread = DB.getNotifications().some((n) => !n.read);
  const dot = document.getElementById("notifDot");
  if (dot) dot.classList.toggle("hidden", !hasUnread);

  if (SState.screen === "home") renderSHome();
  if (SState.screen === "explore") renderSExplore();
  if (SState.screen === "today") renderSToday();
  if (SState.screen === "saved") renderSSaved();
  if (SState.screen === "profile") renderSProfile();
}

// ==========================================================================
// 1. HOME SCREEN (Quick Actions <= 3 taps: Am I Eating Today? + Smart Pick)
// ==========================================================================
function renderSHome() {
  const user = getDemoOrActiveStudent();
  const isLoggedIn = Boolean(getActiveStudent());
  const subMess = DB.getMessById(user.subscribedMessId || "mess-01") || DB.getMesses()[0];
  const today = todayISO();
  const att = DB.getAttendance();
  const getMyChoice = (meal) => {
    const rec = att.find((a) => a.messId === subMess.id && a.studentId === user.id && a.date === today && a.meal === meal);
    return rec ? rec.choice : null;
  };
  const impact = DB.getImpactStats();
  const budget = DB.getBudget();
  const todayLogs = DB.getMyIntake(user.id).filter((r) => r.date === today);
  const todayIntakeNut = todayLogs.length
    ? computeMealNutrition(todayLogs.map((r) => ({ _precomputed: _intakeToComputed(r) })), todayLogs.map(_intakeMultiplier))
    : null;
  const todayCalTxt = todayIntakeNut && todayIntakeNut.totals.energy_kcal != null
    ? `${Math.round(todayIntakeNut.totals.energy_kcal)} kcal${todayIntakeNut.status.energy_kcal === "partial" ? "*" : ""}`
    : (todayLogs.length ? "N/A" : "0 logged");

  document.getElementById("screen-home").innerHTML = `
    <div class="flex-between flex-wrap">
      <div>
        <div class="text-sm text-muted">${isLoggedIn ? "Welcome back" : "Viewing as Guest Demo"}</div>
        <h1>Hi, ${escapeHTML(user.name.split(" ")[0])} 👋</h1>
      </div>
      ${!isLoggedIn ? `<button class="btn btn-primary btn-sm" onclick="openAuthSheet('student','login')">${t("nav_login")}</button>` : `<span class="badge badge-veg">Student</span>`}
    </div>

    <!-- 1-Tap "Am I Eating Today?" Card -->
    <div class="card">
      <div class="flex-between mb-1">
        <h3>✅ ${t("eating_today")}</h3>
        <span class="badge badge-muted">${escapeHTML(subMess.name.split(" ").slice(0, 2).join(" "))}</span>
      </div>
      <p class="text-sm text-muted mb-1">Tell the mess before cutoff so they cook the right amount and waste less food.</p>
      <div class="stack-sm">
        ${["lunch", "dinner"].map((meal) => {
          const ch = getMyChoice(meal);
          const cutoff = (subMess.attendanceCutoff && subMess.attendanceCutoff[meal]) || "10:30";
          return `
            <div class="card-soft">
              <div class="flex-between mb-1">
                <strong style="text-transform:capitalize;">${meal === "lunch" ? "☀️" : "🌙"} ${meal}</strong>
                <span class="text-xs text-muted">Cutoff: ${escapeHTML(cutoff)}</span>
              </div>
              <div class="grid-2">
                <button class="btn btn-sm ${ch === "yes" ? "btn-success" : "btn-secondary"}" onclick="tapAttendance('${subMess.id}','${meal}','yes')">${ch === "yes" ? "✓ " : ""}${t("yes_eating")}</button>
                <button class="btn btn-sm ${ch === "no" ? "btn-danger" : "btn-secondary"}" onclick="tapAttendance('${subMess.id}','${meal}','no')">${ch === "no" ? "✓ " : ""}${t("no_skipping")}</button>
              </div>
            </div>
          `;
        }).join("")}
      </div>
    </div>

    <!-- Main Action: Where Should I Eat Today? (Rule-based, NOT AI) -->
    <div class="card" style="border-color:rgba(249,115,22,0.45);">
      <h3>🧭 ${t("smart_pick_title")}</h3>
      <p class="text-sm text-muted mt-1 mb-2">${t("smart_pick_note")}</p>
      <button class="btn btn-primary btn-block" onclick="openSmartPickSheet()">Get Best Match →</button>
    </div>

    <!-- Quick Shortcuts Grid -->
    <div class="grid-2">
      <button class="card" style="text-align:left;cursor:pointer;" onclick="goStudentScreen('explore')">
        <div style="font-size:1.5rem;">🔍</div>
        <div class="fw-700 mt-1">Explore Messes</div>
        <div class="text-xs text-muted">${DB.getMesses().length} nearby</div>
      </button>
      <button class="card" style="text-align:left;cursor:pointer;" onclick="openMessBattleSheet()">
        <div style="font-size:1.5rem;">⚖️</div>
        <div class="fw-700 mt-1">${t("mess_battle")}</div>
        <div class="text-xs text-muted">Compare up to 3</div>
      </button>
      <button class="card" style="text-align:left;cursor:pointer;" onclick="SState.savedTab='passes';goStudentScreen('saved')">
        <div style="font-size:1.5rem;">🎟️</div>
        <div class="fw-700 mt-1">${t("qr_pass")}</div>
        <div class="text-xs text-muted">${DB.getBookings().filter((b) => b.studentId === user.id && !b.qrUsed).length} active</div>
      </button>
      <button class="card" style="text-align:left;cursor:pointer;" onclick="goStudentScreen('profile')">
        <div style="font-size:1.5rem;">📊</div>
        <div class="fw-700 mt-1">Today's Intake</div>
        <div class="text-xs text-muted">${escapeHTML(todayCalTxt)}</div>
      </button>
      <button class="card" style="text-align:left;cursor:pointer;" onclick="goStudentScreen('profile')">
        <div style="font-size:1.5rem;">💰</div>
        <div class="fw-700 mt-1">${t("budget_tracker")}</div>
        <div class="text-xs text-muted">${money(budget.remaining)} left</div>
      </button>
    </div>

    <!-- Impact banner -->
    <div class="impact-card">
      <div class="flex-between">
        <div>
          <div class="text-xs fw-700 text-green">FOOD SAVED TOGETHER</div>
          <div class="impact-num">${impact.kg} kg · ${impact.servings} meals</div>
        </div>
        <span class="demo-pill">${t("demo_badge")}</span>
      </div>
    </div>
  `;
}

function tapAttendance(messId, meal, choice) {
  const user = getActiveStudent();
  if (!user) {
    showToast("Log in as a student to save your attendance.", "info");
    openAuthSheet("student", "login");
    return;
  }
  DB.setAttendance(messId, user, todayISO(), meal, choice);
  showToast(choice === "yes" ? `Marked: Eating ${meal} today!` : `Marked: Skipping ${meal} today.`, "success");
  renderSHome();
}

// ==========================================================================
// 2. EXPLORE SCREEN (Search + Slide-up Filter Sheet + Mess Battle)
// ==========================================================================
function getFilteredMesses() {
  const f = SState.filters;
  const q = SState.q.trim().toLowerCase();
  return DB.getMesses().filter((m) => {
    if (q) {
      const hay = `${m.name} ${m.landmark} ${m.address} ${m.description} ${Object.values(m.menu || {}).flat().map((i) => i.name).join(" ")}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (f.category !== "all" && m.category !== f.category) return false;
    if (f.serviceMode !== "all" && !(Array.isArray(m.serviceModes) && m.serviceModes.includes(f.serviceMode))) return false;
    if (m.pricing.perPlate < f.minPrice || m.pricing.perPlate > f.maxPrice) return false;
    if (m.pricing.monthly > f.maxMonthly) return false;
    if (m.distanceKm > f.maxDist) return false;
    if (f.minRating > 0 && m.rating < f.minRating) return false;
    if (f.meal !== "all" && !(m.menu && m.menu[f.meal] && m.menu[f.meal].some((i) => i.available))) return false;
    if (f.openNow && getMessOpenStatus(m).code === "closed") return false;
    if (f.hasOffers && !(m.offers && m.offers.length)) return false;
    if (f.maxWait < 99) {
      const wt = getVisibleWaitTime(m);
      if (wt && wt.minutes > f.maxWait) return false;
    }
    if (f.jainOnly) {
      const hasJain = Object.values(m.menu || {}).flat().some((i) => i.jain);
      if (!hasJain) return false;
    }
    if (f.extraSabjiOnly) {
      const hasFreeSabji = Object.values(m.menu || {}).flat().some((i) => getExtraHelpingState(i) === "free");
      if (!hasFreeSabji) return false;
    }
    if (f.excludeAllergens.length > 0) {
      const items = Object.values(m.menu || {}).flat();
      // Keep mess if it has at least one dish safe from selected allergens
      const hasSafe = items.some((i) => !i.allergens || !i.allergens.some((a) => f.excludeAllergens.includes(a)));
      if (!hasSafe) return false;
    }
    return true;
  });
}

function activeFilterCount() {
  const f = SState.filters;
  let c = 0;
  if (f.category !== "all") c++;
  if (f.serviceMode !== "all") c++;
  if (f.minPrice > 0 || f.maxPrice < 150) c++;
  if (f.maxMonthly < 5000) c++;
  if (f.maxDist < 5) c++;
  if (f.minRating > 0) c++;
  if (f.meal !== "all") c++;
  if (f.openNow) c++;
  if (f.hasOffers) c++;
  if (f.maxWait < 99) c++;
  if (f.jainOnly) c++;
  if (f.extraSabjiOnly) c++;
  if (f.excludeAllergens.length) c++;
  return c;
}

function renderSExplore() {
  const list = getFilteredMesses();
  const fc = activeFilterCount();
  document.getElementById("screen-explore").innerHTML = `
    <!-- 3 Service Mode Portals: Dine-In, Takeaway & Delivery -->
    <div class="mode-portal-grid">
      ${[["dine-in", "🪑", t("dine_in"), t("dine_in_sub")], ["takeaway", "🥡", t("takeaway"), t("takeaway_sub")], ["delivery", "🛵", t("delivery"), t("delivery_sub")]].map(([id, ico, lbl, sub]) => `
        <button type="button" class="mode-portal-card ${SState.filters.serviceMode === id ? "active" : ""}" onclick="SState.filters.serviceMode=(SState.filters.serviceMode==='${id}'?'all':'${id}');renderSExplore()">
          <span class="m-ico">${ico}</span>
          <span>${escapeHTML(lbl)}</span>
          <span class="m-sub">${escapeHTML(sub)}</span>
        </button>
      `).join("")}
    </div>

    <div class="search-bar" style="margin-bottom:0;">
      <input id="exploreSearch" class="input" type="search" value="${escapeHTML(SState.q)}" placeholder="${t("search_placeholder")}" oninput="SState.q=this.value;renderExploreCardsOnly()" />
    </div>

    <div class="btn-row">
      <button class="btn btn-secondary" onclick="openFiltersSheet()">⚙️ ${t("filters")}${fc ? ` (${fc})` : ""}</button>
      <button class="btn btn-outline" onclick="openMessBattleSheet()">⚖️ ${t("mess_battle")}</button>
    </div>

    <div class="chip-row">
      ${[["all", "All"], ["veg", "🌱 Veg"], ["non-veg", "🍗 Non-Veg"], ["both", "🍱 Both"]].map(([val, lbl]) => `
        <button class="chip-btn ${SState.filters.category === val ? "active" : ""}" onclick="SState.filters.category='${val}';renderSExplore()">${lbl}</button>
      `).join("")}
    </div>

    <div class="flex-between">
      <span class="text-sm text-muted" id="exploreCount">${list.length} messes found</span>
      ${fc ? `<button class="text-accent fw-700 text-sm" style="background:none;border:none;cursor:pointer;min-height:36px;" onclick="resetSFilters()">${t("reset_filters")}</button>` : ""}
    </div>

    <div id="exploreCardsGrid" class="grid-auto"></div>
  `;
  renderExploreCardsOnly();
}

function renderExploreCardsOnly() {
  const list = getFilteredMesses();
  const count = document.getElementById("exploreCount");
  if (count) count.textContent = `${list.length} messes found`;
  const grid = document.getElementById("exploreCardsGrid");
  if (!grid) return;

  if (!list.length) {
    grid.innerHTML = `
      <div class="empty-state">
        <div class="e-ico">🔍</div>
        <h3>No messes match your filters</h3>
        <p class="text-sm mt-1">Try widening your budget, distance or allergy filter.</p>
        <button class="btn btn-primary mt-2" onclick="resetSFilters()">${t("reset_filters")}</button>
      </div>
    `;
    return;
  }

  grid.innerHTML = list.map((m) => {
    const st = getMessOpenStatus(m);
    const wait = getVisibleWaitTime(m);
    const isFav = DB.isFavorite(m.id);
    const todayPhoto = getTodaysMealPhoto(m, "lunch") || getTodaysMealPhoto(m, "breakfast") || getTodaysMealPhoto(m, "dinner");
    const imgUrl = todayPhoto ? todayPhoto.url : m.coverImage;
    const catBadge = m.category === "veg" ? "badge-veg" : m.category === "non-veg" ? "badge-nonveg" : "badge-both";
    const catLabel = m.category === "veg" ? t("pure_veg") : m.category === "non-veg" ? t("non_veg") : t("both");
    const lunchItems = (m.menu && m.menu.lunch) || [];
    const lunchPreview = (lunchItems.filter((i) => i.available).slice(0, 2).map((i) => i.name).join(", ")) || "Check menu";
    const lunchNut = lunchItems.length ? computeMealNutrition(lunchItems) : null;
    return `
      <article class="mess-card">
        <div class="mess-photo-wrap">
          <img src="${escapeHTML(imgUrl)}" alt="${escapeHTML(m.name)}" loading="lazy" />
          <div class="photo-top-left">
            <span class="badge ${catBadge}">${catLabel}</span>
            <span class="badge ${st.badgeClass}">${escapeHTML(st.label)}</span>
          </div>
          <div class="photo-top-right">
            <button class="fav-btn ${isFav ? "active" : ""}" aria-label="Favorite" onclick="toggleFav('${m.id}')">${isFav ? "❤️" : "🤍"}</button>
          </div>
          <div class="photo-bottom-left">
            ${todayPhoto ? `<span class="photo-tag">📸 Today ${escapeHTML(todayPhoto.date)} ${escapeHTML(todayPhoto.time)}</span>` : ""}
            ${wait ? `<span class="photo-tag">⏱️ ${escapeHTML(wait.label)}</span>` : ""}
          </div>
        </div>
        <div class="mess-body">
          <div class="mess-title-row">
            <h3>${escapeHTML(m.name)}</h3>
            <span class="rating-pill">★ ${m.rating || "New"}</span>
          </div>
          <div class="meta-line">
            <span>📍 ${escapeHTML(m.landmark)} · ${m.distanceKm} km</span>
            <span>🕒 ${escapeHTML(m.timings.open)}–${escapeHTML(m.timings.close)}</span>
          </div>
          <div class="text-sm text-muted">🍛 <strong>Today:</strong> ${escapeHTML(lunchPreview)}</div>
          ${lunchNut ? `
            <div class="mt-1">
              <div class="text-xs text-muted fw-700 mb-1">Lunch nutrition${lunchNut.anyAI ? " · 🤖 AI estimate" : ""}:</div>
              ${renderNutritionGridHTML(lunchNut.totals, lunchNut.status, { compact: true, isIncomplete: lunchNut.isIncomplete, missingNutrients: lunchNut.missingNutrients })}
            </div>
          ` : ""}
          <div class="badge-row">
            ${renderServiceModeBadges(m)}
            ${Object.values(m.menu || {}).flat().some((i) => getExtraHelpingState(i) === "free") ? `<span class="badge badge-veg">✓ ${t("extra_sabji_free")}</span>` : ""}
          </div>
          <div class="badge-row">
            <span class="badge ${m.fssaiStatus === "verified" ? "badge-veg" : "badge-muted"}">
              ${m.fssaiStatus === "verified" ? "✓ FSSAI Checked" : "FSSAI: Owner-provided"}
            </span>
            ${m.offers && m.offers.length ? `<span class="badge badge-accent">🏷️ ${escapeHTML(m.offers[0].code)}</span>` : ""}
          </div>
          <div class="price-strip">
            <div><div class="p-lbl">${t("per_plate")}</div><div class="p-val">${money(m.pricing.perPlate)}</div></div>
            <div><div class="p-lbl">${t("monthly")}</div><div class="p-val text-accent">${money(m.pricing.monthly)}</div></div>
          </div>
          <div class="btn-row">
            <button class="btn btn-primary" onclick="openMessDetailSheet('${m.id}')">${t("view_details")}</button>
            <button class="btn btn-secondary" onclick="addToBattle('${m.id}')">⚖️</button>
          </div>
        </div>
      </article>
    `;
  }).join("");
}

function toggleFav(id) {
  const saved = DB.toggleFavorite(id);
  showToast(saved ? "Saved to favorites!" : "Removed from favorites.", "info");
  renderStudentApp();
}

function resetSFilters() {
  SState.q = "";
  SState.filters = {
    category: "all", serviceMode: "all", minPrice: 0, maxPrice: 150, maxMonthly: 5000, maxDist: 5,
    minRating: 0, meal: "all", openNow: false, hasOffers: false, maxWait: 99,
    excludeAllergens: [], jainOnly: false, extraSabjiOnly: false
  };
  renderSExplore();
}

// Slide-up Filter Sheet
function openFiltersSheet() {
  const f = SState.filters;
  const body = `
    <div class="field">
      <label>Service Portal</label>
      <select id="fMode" class="select">
        <option value="all" ${f.serviceMode === "all" ? "selected" : ""}>All (Dine-In / Takeaway / Delivery)</option>
        <option value="dine-in" ${f.serviceMode === "dine-in" ? "selected" : ""}>🪑 Dine-In</option>
        <option value="takeaway" ${f.serviceMode === "takeaway" ? "selected" : ""}>🥡 Takeaway</option>
        <option value="delivery" ${f.serviceMode === "delivery" ? "selected" : ""}>🛵 Delivery</option>
      </select>
    </div>
    <div class="field">
      <label>Category</label>
      <select id="fCat" class="select">
        <option value="all" ${f.category === "all" ? "selected" : ""}>All</option>
        <option value="veg" ${f.category === "veg" ? "selected" : ""}>Pure Veg</option>
        <option value="non-veg" ${f.category === "non-veg" ? "selected" : ""}>Non-Veg</option>
        <option value="both" ${f.category === "both" ? "selected" : ""}>Veg &amp; Non-Veg</option>
      </select>
    </div>
    <div class="form-2col">
      <div class="field"><label>Min plate (₹)</label><input id="fMinP" class="input" type="number" inputmode="numeric" value="${f.minPrice}" /></div>
      <div class="field"><label>Max plate (₹)</label><input id="fMaxP" class="input" type="number" inputmode="numeric" value="${f.maxPrice}" /></div>
    </div>
    <div class="field">
      <label>Max monthly price: <span id="fMonthVal">${money(f.maxMonthly)}</span></label>
      <input id="fMaxM" class="range" type="range" min="2500" max="5000" step="100" value="${f.maxMonthly}" oninput="document.getElementById('fMonthVal').textContent=money(this.value)" />
    </div>
    <div class="form-2col">
      <div class="field">
        <label>Max distance (km)</label>
        <select id="fDist" class="select">
          <option value="0.5" ${f.maxDist === 0.5 ? "selected" : ""}>0.5 km</option>
          <option value="1" ${f.maxDist === 1 ? "selected" : ""}>1 km</option>
          <option value="2" ${f.maxDist === 2 ? "selected" : ""}>2 km</option>
          <option value="5" ${f.maxDist === 5 ? "selected" : ""}>Any (5 km)</option>
        </select>
      </div>
      <div class="field">
        <label>Min rating</label>
        <select id="fRating" class="select">
          <option value="0" ${f.minRating === 0 ? "selected" : ""}>Any</option>
          <option value="4" ${f.minRating === 4 ? "selected" : ""}>4.0★+</option>
          <option value="4.5" ${f.minRating === 4.5 ? "selected" : ""}>4.5★+</option>
        </select>
      </div>
    </div>
    <div class="form-2col">
      <div class="field">
        <label>Available meal</label>
        <select id="fMeal" class="select">
          <option value="all" ${f.meal === "all" ? "selected" : ""}>Any</option>
          <option value="breakfast" ${f.meal === "breakfast" ? "selected" : ""}>Breakfast</option>
          <option value="lunch" ${f.meal === "lunch" ? "selected" : ""}>Lunch</option>
          <option value="snacks" ${f.meal === "snacks" ? "selected" : ""}>Snacks</option>
          <option value="dinner" ${f.meal === "dinner" ? "selected" : ""}>Dinner</option>
        </select>
      </div>
      <div class="field">
        <label>Max waiting time</label>
        <select id="fWait" class="select">
          <option value="99" ${f.maxWait === 99 ? "selected" : ""}>Any</option>
          <option value="5" ${f.maxWait === 5 ? "selected" : ""}>5 min or less</option>
          <option value="10" ${f.maxWait === 10 ? "selected" : ""}>10 min or less</option>
          <option value="20" ${f.maxWait === 20 ? "selected" : ""}>20 min or less</option>
        </select>
      </div>
    </div>
    <label class="check-row"><input id="fOpen" type="checkbox" ${f.openNow ? "checked" : ""} /> Open right now</label>
    <label class="check-row"><input id="fOffers" type="checkbox" ${f.hasOffers ? "checked" : ""} /> Has special offers</label>
    <label class="check-row"><input id="fSabji" type="checkbox" ${f.extraSabjiOnly ? "checked" : ""} /> ✓ Free extra sabji available</label>
    <label class="check-row"><input id="fJain" type="checkbox" ${f.jainOnly ? "checked" : ""} /> 🕊️ Jain options available</label>
    <div class="divider"></div>
    <div class="field">
      <label>Avoid allergens (keep messes with safe dishes)</label>
      <div class="chip-row">
        ${ALLERGEN_OPTIONS.filter((a) => a.id !== "jain").map((a) => `
          <label class="chip-btn" style="font-size:0.85rem;">
            <input type="checkbox" class="fAllergen" value="${a.id}" ${f.excludeAllergens.includes(a.id) ? "checked" : ""} /> ${a.icon} ${a.label}
          </label>
        `).join("")}
      </div>
      <span class="hint">${t("allergy_warning")}</span>
    </div>
  `;
  const footer = `
    <button class="btn btn-secondary" onclick="resetSFilters();closeSheet('filterSheet')">${t("reset_filters")}</button>
    <button class="btn btn-primary" style="flex:1;" onclick="applyFiltersFromSheet()">${t("apply_filters")}</button>
  `;
  openSheet({ id: "filterSheet", title: `⚙️ ${t("filters")}`, bodyHTML: body, footerHTML: footer, onBack: () => closeSheet("filterSheet") });
}

function applyFiltersFromSheet() {
  const f = SState.filters;
  f.serviceMode = document.getElementById("fMode").value;
  f.category = document.getElementById("fCat").value;
  f.minPrice = Number(document.getElementById("fMinP").value) || 0;
  f.maxPrice = Number(document.getElementById("fMaxP").value) || 150;
  f.maxMonthly = Number(document.getElementById("fMaxM").value) || 5000;
  f.maxDist = Number(document.getElementById("fDist").value) || 5;
  f.minRating = Number(document.getElementById("fRating").value) || 0;
  f.meal = document.getElementById("fMeal").value;
  f.maxWait = Number(document.getElementById("fWait").value) || 99;
  f.openNow = document.getElementById("fOpen").checked;
  f.hasOffers = document.getElementById("fOffers").checked;
  f.extraSabjiOnly = document.getElementById("fSabji").checked;
  f.jainOnly = document.getElementById("fJain").checked;
  f.excludeAllergens = Array.from(document.querySelectorAll(".fAllergen:checked")).map((c) => c.value);
  closeSheet("filterSheet");
  renderSExplore();
}

// ==========================================================================
// 2B. MESS BATTLE (Stacked rows that fit 360px cleanly!)
// ==========================================================================
function addToBattle(id) {
  if (!SState.battleIds.includes(id)) {
    if (SState.battleIds.length >= 3) SState.battleIds.shift();
    SState.battleIds.push(id);
  }
  openMessBattleSheet();
}

function openMessBattleSheet() {
  const messes = DB.getMesses();
  const opts = (sel) => `<option value="">-- None --</option>` + messes.map((m) => `<option value="${m.id}" ${m.id === sel ? "selected" : ""}>${escapeHTML(m.name)}</option>`).join("");
  const chosen = SState.battleIds.map((id) => DB.getMessById(id)).filter(Boolean);

  // Pick best value based on preference
  let best = null;
  let why = "";
  if (chosen.length) {
    if (SState.battlePref === "budget") {
      best = chosen.reduce((a, b) => (a.pricing.monthly < b.pricing.monthly ? a : b));
      why = `Lowest monthly price (${money(best.pricing.monthly)}/mo).`;
    } else if (SState.battlePref === "rating") {
      best = chosen.reduce((a, b) => (a.rating >= b.rating ? a : b));
      why = `Highest student rating (${best.rating}★).`;
    } else if (SState.battlePref === "distance") {
      best = chosen.reduce((a, b) => (a.distanceKm <= b.distanceKm ? a : b));
      why = `Closest to campus (${best.distanceKm} km).`;
    } else if (SState.battlePref === "wait") {
      const waitScore = (m) => { const w = getVisibleWaitTime(m); return w ? w.minutes : 99; };
      best = chosen.reduce((a, b) => (waitScore(a) <= waitScore(b) ? a : b));
      const bw = getVisibleWaitTime(best);
      why = bw ? `Shortest live wait time (${bw.label}).` : "No recent wait reported.";
    } else {
      const score = (m) => ((m.rating * 20 + m.hygieneRating * 10) / Math.max(1, m.pricing.perPlate));
      best = chosen.reduce((a, b) => (score(a) >= score(b) ? a : b));
      why = `Best rating & hygiene (${best.rating}★ / ${best.hygieneRating}★) for ${money(best.pricing.perPlate)} per plate.`;
    }
  }

  const row = (label, fn) => `
    <div class="battle-row">
      <div class="battle-row-label">${label}</div>
      <div class="battle-row-items">
        ${chosen.map((m) => {
          const r = fn(m);
          return `<div class="battle-item ${r.best ? "best" : ""}"><span class="battle-name">${escapeHTML(m.name.split(" ").slice(0, 2).join(" "))}</span><span class="battle-val">${r.text}</span></div>`;
        }).join("")}
      </div>
    </div>
  `;

  const minOf = (arr) => Math.min(...arr);
  const maxOf = (arr) => Math.max(...arr);

  const body = `
    <div class="stack-sm mb-2">
      <div class="field" style="margin-bottom:6px;"><label>Mess 1</label><select class="select" onchange="SState.battleIds[0]=this.value;openMessBattleSheet()">${opts(SState.battleIds[0])}</select></div>
      <div class="field" style="margin-bottom:6px;"><label>Mess 2</label><select class="select" onchange="SState.battleIds[1]=this.value;openMessBattleSheet()">${opts(SState.battleIds[1])}</select></div>
      <div class="field" style="margin-bottom:6px;"><label>Mess 3</label><select class="select" onchange="SState.battleIds[2]=this.value;openMessBattleSheet()">${opts(SState.battleIds[2])}</select></div>
      <div class="field"><label>Your priority</label>
        <select class="select" onchange="SState.battlePref=this.value;openMessBattleSheet()">
          <option value="value" ${SState.battlePref === "value" ? "selected" : ""}>Best value for money</option>
          <option value="budget" ${SState.battlePref === "budget" ? "selected" : ""}>Lowest monthly price</option>
          <option value="rating" ${SState.battlePref === "rating" ? "selected" : ""}>Highest rating</option>
          <option value="distance" ${SState.battlePref === "distance" ? "selected" : ""}>Closest distance</option>
          <option value="wait" ${SState.battlePref === "wait" ? "selected" : ""}>Shortest wait time</option>
        </select>
      </div>
    </div>

    ${best ? `<div class="notice notice-ok mb-2">🏆 <strong>Best Pick: ${escapeHTML(best.name)}</strong><br/><span class="text-sm">${escapeHTML(why)}</span></div>` : ""}

    ${chosen.length ? `
      ${row("Breakfast / Lunch / Dinner", (m) => ({ text: `${money(m.pricing.breakfast)} / ${money(m.pricing.lunch)} / ${money(m.pricing.dinner)}`, best: m.pricing.lunch === minOf(chosen.map((x) => x.pricing.lunch)) }))}
      ${row("Monthly Subscription", (m) => ({ text: money(m.pricing.monthly), best: m.pricing.monthly === minOf(chosen.map((x) => x.pricing.monthly)) }))}
      ${row("Category", (m) => ({ text: m.category === "veg" ? "Pure Veg" : m.category === "non-veg" ? "Non-Veg" : "Both", best: false }))}
      ${row("Lunch Serving Weight", (m) => {
        const it = m.menu && m.menu.lunch && m.menu.lunch[0];
        return { text: it ? `${it.servingWeight} ${it.unit}` : "—", best: false };
      })}
      ${row("Free Extra Sabji", (m) => {
        const has = (m.menu && m.menu.lunch || []).some((i) => getExtraHelpingState(i) === "free");
        return { text: has ? "✓ Free" : "No", best: has };
      })}
      ${row("Service Portals", (m) => ({
        text: (m.serviceModes || ["dine-in"]).map((id) => id === "dine-in" ? "Dine-In" : id === "takeaway" ? "Takeaway" : "Delivery").join(", "),
        best: (m.serviceModes || []).length === 3
      }))}
      ${row("Today's Lunch Menu", (m) => ({ text: (m.menu && m.menu.lunch ? m.menu.lunch.slice(0, 2).map((i) => i.name).join(", ") : "—"), best: false }))}
      ${row("Distance", (m) => ({ text: `${m.distanceKm} km`, best: m.distanceKm === minOf(chosen.map((x) => x.distanceKm)) }))}
      ${row("Rating & Hygiene", (m) => ({ text: `${m.rating}★ / ${m.hygieneRating}★`, best: m.rating === maxOf(chosen.map((x) => x.rating)) }))}
      ${row("Timings & Status", (m) => ({ text: `${m.timings.open}–${m.timings.close} · ${getMessOpenStatus(m).label}`, best: getMessOpenStatus(m).code === "open" }))}
      ${row("Waiting Time", (m) => { const w = getVisibleWaitTime(m); return { text: w ? w.label : "Not recently updated", best: false }; })}
      ${row("Facilities", (m) => ({ text: m.facilities.slice(0, 3).join(", "), best: false }))}
    ` : `<div class="empty-state"><p>Select at least one mess above.</p></div>`}
  `;
  openSheet({ id: "battleSheet", title: `⚖️ ${t("mess_battle")}`, bodyHTML: body, onBack: () => closeSheet("battleSheet") });
}

// ==========================================================================
// 2C. "WHERE SHOULD I EAT TODAY?" (Stepped Wizard + Back button on every step
//     + Shows TODAY'S MEAL items right inside each matching mess! Rule-based, NOT AI)
// ==========================================================================
function openSmartPickSheet(resetStep = true) {
  if (resetStep) SState.smartPick.step = 1;
  renderSmartPickStep();
}

function goSmartPickStep(nextStep) {
  SState.smartPick.step = Math.max(1, Math.min(4, nextStep));
  renderSmartPickStep();
}

function saveSmartPickFields() {
  const get = (id) => document.getElementById(id);
  const sp = SState.smartPick;
  if (get("spMeal")) sp.meal = get("spMeal").value;
  if (get("spMode")) sp.serviceMode = get("spMode").value;
  if (get("spDiet")) sp.diet = get("spDiet").value;
  if (get("spBudget")) sp.budget = Number(get("spBudget").value) || 85;
  if (get("spSabji")) sp.extraSabjiOnly = get("spSabji").checked;
  if (get("spDist")) sp.dist = Number(get("spDist").value) || 1.5;
  if (get("spRating")) sp.rating = Number(get("spRating").value) || 0;
  if (get("spWait")) sp.maxWait = Number(get("spWait").value) || 99;
}

function renderSmartPickStep() {
  const sp = SState.smartPick;
  const step = sp.step;
  const stepper = `
    <div class="stepper">
      ${[1, 2, 3, 4].map((n) => `<div class="step-dot ${step === n ? "active" : step > n ? "done" : ""}"></div>`).join("")}
    </div>
    <div class="text-xs text-muted mb-1">Step ${step} of 4 · ${t("smart_pick_note")}</div>
  `;

  let body = stepper;
  let footer = "";
  const onBack = step === 1 ? () => closeSheet("smartPickSheet") : () => { saveSmartPickFields(); goSmartPickStep(step - 1); };

  if (step === 1) {
    body += `
      <div class="field"><label>Which meal are you looking for?</label>
        <select id="spMeal" class="select">
          <option value="breakfast" ${sp.meal === "breakfast" ? "selected" : ""}>🌅 Breakfast</option>
          <option value="lunch" ${sp.meal === "lunch" ? "selected" : ""}>☀️ Lunch</option>
          <option value="snacks" ${sp.meal === "snacks" ? "selected" : ""}>☕ Evening Snacks</option>
          <option value="dinner" ${sp.meal === "dinner" ? "selected" : ""}>🌙 Dinner</option>
        </select>
      </div>
      <div class="field"><label>How do you want to eat?</label>
        <div class="mode-portal-grid" style="grid-template-columns:repeat(2,1fr);">
          ${[["all", "✨", "Any Mode"], ["dine-in", "🪑", t("dine_in")], ["takeaway", "🥡", t("takeaway")], ["delivery", "🛵", t("delivery")]].map(([id, ico, lbl]) => `
            <button type="button" class="mode-portal-card ${sp.serviceMode === id ? "active" : ""}" style="min-height:62px;" onclick="saveSmartPickFields();SState.smartPick.serviceMode='${id}';renderSmartPickStep()">
              <span class="m-ico">${ico}</span><span>${escapeHTML(lbl)}</span>
            </button>
          `).join("")}
        </div>
        <input type="hidden" id="spMode" value="${sp.serviceMode}" />
      </div>
    `;
    footer = `
      <button type="button" class="btn btn-secondary" onclick="closeSheet('smartPickSheet')">${t("back")}</button>
      <button type="button" class="btn btn-primary" style="flex:1;" onclick="saveSmartPickFields();goSmartPickStep(2)">${t("next")}</button>
    `;
  } else if (step === 2) {
    body += `
      <div class="field"><label>Food Preference</label>
        <select id="spDiet" class="select">
          <option value="all" ${sp.diet === "all" ? "selected" : ""}>Any (Veg &amp; Non-Veg)</option>
          <option value="veg" ${sp.diet === "veg" ? "selected" : ""}>🌱 Pure Veg only</option>
          <option value="non-veg" ${sp.diet === "non-veg" ? "selected" : ""}>🍗 Non-Veg</option>
        </select>
      </div>
      <div class="field"><label>Max budget for ${escapeHTML(sp.meal)} (₹)</label>
        <input id="spBudget" class="input" type="number" inputmode="numeric" min="20" value="${sp.budget}" />
      </div>
      <label class="check-row"><input id="spSabji" type="checkbox" ${sp.extraSabjiOnly ? "checked" : ""} /> ✓ Only show meals with <strong>free extra sabji</strong></label>
    `;
    footer = `
      <button type="button" class="btn btn-secondary" onclick="saveSmartPickFields();goSmartPickStep(1)">${t("back")}</button>
      <button type="button" class="btn btn-primary" style="flex:1;" onclick="saveSmartPickFields();goSmartPickStep(3)">${t("next")}</button>
    `;
  } else if (step === 3) {
    body += `
      <div class="field"><label>Max distance (km)</label>
        <input id="spDist" class="input" type="number" step="0.1" inputmode="decimal" value="${sp.dist}" />
      </div>
      <div class="form-2col">
        <div class="field"><label>Min rating</label>
          <select id="spRating" class="select">
            <option value="0" ${sp.rating === 0 ? "selected" : ""}>Any</option>
            <option value="4" ${sp.rating === 4 ? "selected" : ""}>4.0★+</option>
            <option value="4.5" ${sp.rating === 4.5 ? "selected" : ""}>4.5★+</option>
          </select>
        </div>
        <div class="field"><label>Max wait (min)</label>
          <select id="spWait" class="select">
            <option value="99" ${sp.maxWait === 99 ? "selected" : ""}>Any</option>
            <option value="5" ${sp.maxWait === 5 ? "selected" : ""}>5 min</option>
            <option value="10" ${sp.maxWait === 10 ? "selected" : ""}>10 min</option>
            <option value="20" ${sp.maxWait === 20 ? "selected" : ""}>20 min</option>
          </select>
        </div>
      </div>
    `;
    footer = `
      <button type="button" class="btn btn-secondary" onclick="saveSmartPickFields();goSmartPickStep(2)">${t("back")}</button>
      <button type="button" class="btn btn-primary" style="flex:1;" onclick="saveSmartPickFields();goSmartPickStep(4)">Show Matches &amp; Today's Meal →</button>
    `;
  } else {
    // Step 4: Matching messes WITH Today's Meal displayed directly!
    const matches = computeSmartPickMatches(sp);
    body += buildSmartPickResultsHTML(matches, sp);
    footer = `
      <button type="button" class="btn btn-secondary" onclick="goSmartPickStep(3)">${t("back")}</button>
      <button type="button" class="btn btn-outline" style="flex:1;" onclick="goSmartPickStep(1)">Change Meal</button>
    `;
  }

  openSheet({ id: "smartPickSheet", title: `🧭 ${t("smart_pick_title")}`, bodyHTML: body, footerHTML: footer, onBack });
}

function computeSmartPickMatches(sp) {
  return DB.getMesses().filter((m) => {
    if (sp.serviceMode !== "all" && !(Array.isArray(m.serviceModes) && m.serviceModes.includes(sp.serviceMode))) return false;
    if (sp.diet === "veg" && m.category === "non-veg") return false;
    if (sp.diet === "non-veg" && m.category === "veg") return false;
    const mealPrice = m.pricing[sp.meal] || m.pricing.perPlate;
    if (mealPrice > sp.budget) return false;
    if (m.distanceKm > sp.dist) return false;
    if (m.rating < sp.rating) return false;
    const w = getVisibleWaitTime(m);
    if (sp.maxWait < 99 && w && w.minutes > sp.maxWait) return false;
    if (sp.extraSabjiOnly) {
      const slotItems = (m.menu && m.menu[sp.meal]) || [];
      if (!slotItems.some((i) => getExtraHelpingState(i) === "free")) return false;
    }
    return true;
  });
}

function buildSmartPickResultsHTML(matches, sp) {
  if (!matches.length) {
    return `<div class="empty-state"><p>No mess matched ₹${sp.budget}, ${sp.dist} km, and your preferences. Tap <strong>← Back</strong> to adjust filters.</p></div>`;
  }
  const minPrice = Math.min(...matches.map((m) => m.pricing[sp.meal] || m.pricing.perPlate));
  const minMonthly = Math.min(...matches.map((m) => m.pricing.monthly));
  const maxRating = Math.max(...matches.map((m) => m.rating));
  const minDist = Math.min(...matches.map((m) => m.distanceKm));
  const minWait = Math.min(...matches.map((m) => { const w = getVisibleWaitTime(m); return w ? w.minutes : 999; }));

  return `<div class="stack">${matches.map((m) => {
    const price = m.pricing[sp.meal] || m.pricing.perPlate;
    const w = getVisibleWaitTime(m);
    const items = (m.menu && m.menu[sp.meal]) || [];
    const todayPhoto = getTodaysMealPhoto(m, sp.meal);
    const reasons = ["Within budget"];
    if (m.rating === maxRating) reasons.push("Highest rated");
    if (m.distanceKm === minDist) reasons.push("Closest");
    if (w && w.minutes === minWait && minWait < 999) reasons.push("Shortest wait");
    if (m.pricing.monthly === minMonthly) reasons.push("Best monthly package");
    if (price === minPrice) reasons.push("Best value");
    if (items.some((i) => getExtraHelpingState(i) === "free")) reasons.push("Free extra sabji");

    return `
      <div class="card-soft">
        <div class="flex-between">
          <strong>${escapeHTML(m.name)}</strong>
          <span class="rating-pill">${money(price)}</span>
        </div>
        <div class="text-xs text-muted mt-1">📍 ${m.distanceKm} km · ★ ${m.rating}${w ? ` · ⏱️ ${w.label}` : ""}</div>
        <div class="badge-row mt-1">${renderServiceModeBadges(m)}</div>
        <div class="badge-row mt-1">${reasons.map((r) => `<span class="badge badge-veg">✓ ${r}</span>`).join("")}</div>

        <!-- Today's Meal for Selected Slot -->
        <div class="card mt-1" style="padding:10px;">
          <div class="text-xs fw-700 text-accent mb-1" style="text-transform:uppercase;">🍛 Today's ${escapeHTML(sp.meal)} meal</div>
          ${todayPhoto ? `<img src="${escapeHTML(todayPhoto.url)}" alt="Today's ${escapeHTML(sp.meal)}" class="photo-preview mb-1" style="max-height:130px;" loading="lazy" /><div class="text-xs text-muted mb-1">📸 Uploaded ${escapeHTML(todayPhoto.date)} ${escapeHTML(todayPhoto.time)}</div>` : ""}
          ${items.length ? (() => {
            const spNut = computeMealNutrition(items);
            return `
              <div class="mb-1">
                <div class="flex-between flex-wrap text-xs">
                  <strong>Full ${escapeHTML(sp.meal)} nutrition${spNut.anyAI ? " (incl. AI estimate)" : ""}</strong>
                  <span class="badge ${spNut.isIncomplete ? "badge-both" : "badge-veg"}">${spNut.isIncomplete ? "Incomplete" : "Complete"}</span>
                </div>
                ${renderNutritionGridHTML(spNut.totals, spNut.status, { compact: true, isIncomplete: spNut.isIncomplete, missingNutrients: spNut.missingNutrients })}
              </div>
            `;
          })() : ""}
          ${items.length ? items.map((it) => {
            const itNut = computeItemNutrition(it);
            return `
            <div style="padding:6px 0;border-bottom:1px solid var(--border);">
              <div class="flex-between text-sm">
                <span>${it.veg ? "🌱" : "🍗"} <strong>${escapeHTML(it.name)}</strong></span>
                <span>${it.price > 0 ? money(it.price) : "Incl."}</span>
              </div>
              <div class="text-xs text-muted">⚖️ ${it.servingWeight} ${escapeHTML(it.unit)} (${escapeHTML(itNut.conversionFormula)}) · ${it.available ? `~${estimateServingsLeft(it)} ${t("servings_left")}` : `<span class="text-red">${t("unavailable")}</span>`}</div>
              <div class="badge-row mt-1">${renderNutritionSourceBadge(itNut.source, itNut.sourceLabel)}${renderExtraHelpingBadge(it)}</div>
              ${renderNutritionGridHTML(itNut.values, {}, { compact: true, isIncomplete: itNut.isIncomplete, missingNutrients: _missingNutrientLabels(itNut.missingKeys) })}
              <button type="button" class="btn btn-secondary btn-sm mt-1" onclick="openLogIntakeSheet('${m.id}','${escapeHTML(sp.meal)}','${escapeHTML(it.id)}',null,() => { closeSheet('intakeSheet'); openSmartPickSheet(false); })">🍽️ I ate this</button>
            </div>
          `;
          }).join("") : `<p class="text-xs text-muted">Menu for today's ${escapeHTML(sp.meal)} not posted yet.</p>`}
        </div>

        <div class="btn-row mt-1">
          <button class="btn btn-primary btn-sm" onclick="openMessDetailSheet('${m.id}', () => { closeSheet('detailSheet'); openSmartPickSheet(false); })">${t("view_details")}</button>
          <button class="btn btn-secondary btn-sm" onclick="openBookSheet('${m.id}', () => { closeSheet('bookSheet'); openSmartPickSheet(false); })">${t("book_meal")}</button>
        </div>
      </div>
    `;
  }).join("")}</div>`;
}

// ==========================================================================
// 3. TODAY SCREEN (Today's Menus with weights + Menu Voting polls)
// ==========================================================================
function renderSToday() {
  const el = document.getElementById("screen-today");
  el.innerHTML = `
    <div class="flex-between">
      <h2>🍽️ Today</h2>
      <span class="text-xs text-muted">${todayISO()}</span>
    </div>
    <div class="subtab-bar">
      <button class="subtab-btn ${SState.todayTab === "menu" ? "active" : ""}" onclick="SState.todayTab='menu';renderSToday()">📋 Today's Menu</button>
      <button class="subtab-btn ${SState.todayTab === "vote" ? "active" : ""}" onclick="SState.todayTab='vote';renderSToday()">🗳️ ${t("menu_voting")}</button>
    </div>
    ${SState.todayTab === "menu" ? renderTodayMenuHTML() : renderMenuVotingHTML()}
  `;
}

function renderTodayMenuHTML() {
  const messes = DB.getMesses();
  const meal = SState.todayMeal;
  const rows = [];
  messes.forEach((m) => {
    const items = (m.menu && m.menu[meal]) || [];
    if (items.length) {
      rows.push({ mess: m, items, photo: getTodaysMealPhoto(m, meal) });
    }
  });

  return `
    <div class="chip-row">
      ${[["breakfast", "🌅 Breakfast"], ["lunch", "☀️ Lunch"], ["snacks", "☕ Snacks"], ["dinner", "🌙 Dinner"]].map(([k, l]) => `
        <button class="chip-btn ${meal === k ? "active" : ""}" onclick="SState.todayMeal='${k}';renderSToday()">${l}</button>
      `).join("")}
    </div>
    <div class="notice notice-warn text-sm">⚠️ ${t("allergy_warning")}</div>
    ${rows.length ? rows.map(({ mess, items, photo }) => {
      const mealNut = computeMealNutrition(items);
      return `
      <div class="card">
        <div class="flex-between flex-wrap mb-1">
          <div>
            <h3>${escapeHTML(mess.name)}</h3>
            <div class="text-xs text-muted">${t("last_updated")}: ${timeAgoText(mess.menuLastUpdated)}</div>
          </div>
          <button class="btn btn-secondary btn-sm" onclick="openMessDetailSheet('${mess.id}')">Open</button>
        </div>
        ${photo ? `
          <img src="${escapeHTML(photo.url)}" alt="Today's ${meal} at ${escapeHTML(mess.name)}" class="photo-preview mb-1" loading="lazy" />
          <div class="text-xs text-muted mb-1">📸 Uploaded ${escapeHTML(photo.date)} at ${escapeHTML(photo.time)}</div>
        ` : ""}
        <details class="card-soft mb-1">
          <summary style="cursor:pointer;list-style:none;">
            <div class="flex-between flex-wrap" style="gap:6px;">
              <strong class="text-sm" style="text-transform:capitalize;">📊 Full ${meal} total${mealNut.anyAI ? " · 🤖 AI estimate" : ""}</strong>
              <span class="badge ${mealNut.isIncomplete ? "badge-both" : "badge-veg"}">${mealNut.isIncomplete ? "Incomplete" : "Complete"}</span>
            </div>
            ${renderNutritionGridHTML(mealNut.totals, mealNut.status, { compact: true, isIncomplete: mealNut.isIncomplete, missingNutrients: mealNut.missingNutrients })}
            <span class="text-xs text-accent fw-700">Tap for all 12 nutrients ▾</span>
          </summary>
          <div class="mt-1">
            ${renderNutritionGridHTML(mealNut.totals, mealNut.status, { title: `${mess.name} — ${meal}`, isIncomplete: mealNut.isIncomplete, missingNutrients: mealNut.missingNutrients })}
          </div>
        </details>
        <div class="stack-sm">
          ${items.map((it) => {
            const left = estimateServingsLeft(it);
            const itNut = computeItemNutrition(it);
            return `
              <div class="card-soft">
                <div class="flex-between">
                  <strong>${it.veg ? "🌱" : "🍗"} ${escapeHTML(it.name)}</strong>
                  <strong>${it.price > 0 ? money(it.price) : "Included"}</strong>
                </div>
                <div class="text-xs text-muted mt-1">
                  ⚖️ ${it.servingWeight} ${escapeHTML(it.unit)} (${escapeHTML(itNut.conversionFormula)}) · ${it.available ? `~${left} ${t("servings_left")}` : `<span class="text-red fw-700">${t("unavailable")}</span>`}
                </div>
                <div class="badge-row mt-1">
                  ${renderNutritionSourceBadge(itNut.source, itNut.sourceLabel)}
                  ${renderExtraHelpingBadge(it)}
                  ${it.jain ? `<span class="badge badge-veg">🕊️ Jain</span>` : ""}
                  ${(it.allergens || []).map((a) => `<span class="badge badge-muted">${escapeHTML(a)}</span>`).join("")}
                </div>
                ${renderNutritionGridHTML(itNut.values, {}, { compact: true, isIncomplete: itNut.isIncomplete, missingNutrients: _missingNutrientLabels(itNut.missingKeys) })}
                <details class="mt-1">
                  <summary class="text-xs text-accent fw-700" style="cursor:pointer;">All 12 nutrients ▾</summary>
                  <div class="mt-1">
                    ${itNut.source === "ai" && itNut.ingredients.length ? `<div class="text-xs text-muted mb-1"><strong>Ingredients (per 100 g):</strong> ${itNut.ingredients.map((g) => `${escapeHTML(g.name)} (${g.approxGramsPer100g ?? "?"}g)`).join(", ")}</div>` : ""}
                    ${renderNutritionGridHTML(itNut.values, {}, { title: `${it.name} (${itNut.grams} g)`, isIncomplete: itNut.isIncomplete, missingNutrients: _missingNutrientLabels(itNut.missingKeys) })}
                  </div>
                </details>
                <div class="btn-row mt-1">
                  <button type="button" class="btn btn-primary btn-sm" onclick="openLogIntakeSheet('${mess.id}','${escapeHTML(meal)}','${escapeHTML(it.id)}')">🍽️ I ate this</button>
                </div>
              </div>
            `;
          }).join("")}
        </div>
      </div>
    `;
    }).join("") : `<div class="empty-state"><p>No items posted for ${meal} yet.</p></div>`}
  `;
}

function renderMenuVotingHTML() {
  const user = getDemoOrActiveStudent();
  const polls = DB.getPolls();
  if (!polls.length) return `<div class="empty-state"><p>No active polls yet.</p></div>`;
  return polls.map((p) => {
    const mess = DB.getMessById(p.messId);
    const voted = p.voters.includes(user.id);
    const total = p.options.reduce((s, o) => s + o.votes, 0) || 1;
    return `
      <div class="card">
        <div class="text-xs text-accent fw-700">${escapeHTML(mess ? mess.name : "")}</div>
        <h3 class="mb-1">${escapeHTML(p.title)}</h3>
        <div class="stack-sm">
          ${p.options.map((o) => {
            const pct = Math.round((o.votes / total) * 100);
            return `
              <button class="card-soft" style="text-align:left;cursor:${voted ? "default" : "pointer"};width:100%;" ${voted ? "disabled" : ""} onclick="castPollVote('${p.id}','${o.id}')">
                <div class="flex-between mb-1"><span>${escapeHTML(o.label)}</span><strong>${o.votes} (${pct}%)</strong></div>
                <div class="bar-bg"><div class="bar-fill" style="width:${pct}%"></div></div>
              </button>
            `;
          }).join("")}
        </div>
        <p class="text-xs text-muted mt-1">${voted ? "✓ You already voted in this poll (1 vote per student)." : "Tap an option to vote."}</p>
      </div>
    `;
  }).join("");
}

async function castPollVote(pollId, optionId) {
  if (!getActiveStudent()) {
    showToast("Log in as a student to vote in polls.", "info");
    openAuthSheet("student", "login");
    return;
  }
  try {
    await DB.votePoll(pollId, optionId);
    showToast("Vote recorded! Thanks for helping plan next week.", "success");
    renderSToday();
  } catch (err) {
    showToast(err.message, "error");
  }
}

// ==========================================================================
// 4. SAVED SCREEN (QR Meal Passes, Favorites, Recent, Subscription Compare)
// ==========================================================================
function renderSSaved() {
  const user = getDemoOrActiveStudent();
  let content = "";
  if (SState.savedTab === "passes") {
    const list = DB.getBookings().filter((b) => b.studentId === user.id);
    content = list.length ? list.map((b) => `
      <div class="card">
        <div class="flex-between flex-wrap mb-1">
          <div>
            <h3>${escapeHTML(b.messName)}</h3>
            <div class="text-sm text-muted">${escapeHTML(b.mealType)} · ${escapeHTML(b.date)} · ${money(b.amount)}</div>
            <div class="badge-row mt-1">
              <span class="badge ${b.orderMode === "delivery" ? "badge-blue" : b.orderMode === "takeaway" ? "badge-both" : "badge-muted"}">
                ${getServiceModeMeta(b.orderMode || "dine-in").icon} ${escapeHTML(getServiceModeMeta(b.orderMode || "dine-in").label)}
              </span>
              <span class="badge ${b.paymentStatus === "paid" ? "badge-veg" : "badge-muted"}">
                ${b.paymentStatus === "paid" ? "💳 Paid Online" : (b.paymentMethod === "cod" ? "💵 COD" : "💵 Pay at Mess")}
              </span>
            </div>
            ${b.orderMode === "delivery" && b.deliveryAddress ? `<div class="text-xs text-muted mt-1">📍 Deliver to: ${escapeHTML(b.deliveryAddress)}</div>` : ""}
          </div>
          <span class="badge ${b.status === "completed" ? "badge-veg" : b.status === "cancelled" ? "badge-nonveg" : "badge-accent"}">${escapeHTML(b.status)}</span>
        </div>
        <div style="text-align:center;" class="mt-1">
          <div class="qr-box">
            ${MiniQR.toSVG(b.passCode, 152)}
            <div class="qr-code-text">${escapeHTML(b.passCode)}</div>
          </div>
          <p class="text-xs text-muted mt-1">${b.qrUsed ? "✓ Already used (single-use pass). You can now review this mess!" : "Show this QR or short code to the mess owner once."}</p>
        </div>
        ${b.status === "completed" ? `<button class="btn btn-outline btn-block mt-1" onclick="openMessDetailSheet('${b.messId}')">✍️ Write Verified Review</button>` : ""}
      </div>
    `).join("") : `<div class="empty-state"><div class="e-ico">🎟️</div><h3>No bookings yet</h3><p class="text-sm mt-1">Book a meal from any mess to get your QR Meal Pass.</p></div>`;
  } else if (SState.savedTab === "favs") {
    const favs = DB.getFavorites().map((id) => DB.getMessById(id)).filter(Boolean);
    content = favs.length ? favs.map((m) => `
      <div class="card flex-between flex-wrap">
        <div>
          <h3>${escapeHTML(m.name)}</h3>
          <div class="text-sm text-muted">${money(m.pricing.perPlate)}/plate · ${money(m.pricing.monthly)}/mo · ${m.distanceKm} km</div>
        </div>
        <div class="btn-row" style="flex:0 0 auto;">
          <button class="btn btn-primary btn-sm" onclick="openMessDetailSheet('${m.id}')">Open</button>
          <button class="btn btn-danger btn-sm" onclick="toggleFav('${m.id}')">Remove</button>
        </div>
      </div>
    `).join("") : `<div class="empty-state"><p>No favorites saved yet.</p></div>`;
  } else if (SState.savedTab === "recent") {
    const rec = DB.getRecent().map((id) => DB.getMessById(id)).filter(Boolean);
    content = rec.length ? rec.map((m) => `
      <div class="card flex-between">
        <div><strong>${escapeHTML(m.name)}</strong><div class="text-xs text-muted">📍 ${escapeHTML(m.landmark)}</div></div>
        <button class="btn btn-secondary btn-sm" onclick="openMessDetailSheet('${m.id}')">View</button>
      </div>
    `).join("") : `<div class="empty-state"><p>Nothing recently viewed.</p></div>`;
  } else {
    const sorted = [...DB.getMesses()].sort((a, b) => a.pricing.monthly - b.pricing.monthly);
    content = sorted.map((m, idx) => `
      <div class="card flex-between flex-wrap">
        <div>
          <strong>${idx === 0 ? "🏆 " : ""}${escapeHTML(m.name)}</strong>
          <div class="text-xs text-muted">Weekly: ${money(m.pricing.weekly)} · Per plate: ${money(m.pricing.perPlate)}</div>
        </div>
        <div style="text-align:right;">
          <div class="fw-700 text-accent">${money(m.pricing.monthly)}/mo</div>
          <div class="text-xs text-muted">${m.rating}★</div>
        </div>
      </div>
    `).join("");
  }

  document.getElementById("screen-saved").innerHTML = `
    <h2>❤️ Saved &amp; Passes</h2>
    <div class="subtab-bar">
      <button class="subtab-btn ${SState.savedTab === "passes" ? "active" : ""}" onclick="SState.savedTab='passes';renderSSaved()">🎟️ QR Passes</button>
      <button class="subtab-btn ${SState.savedTab === "favs" ? "active" : ""}" onclick="SState.savedTab='favs';renderSSaved()">❤️ Favorites</button>
      <button class="subtab-btn ${SState.savedTab === "recent" ? "active" : ""}" onclick="SState.savedTab='recent';renderSSaved()">🕘 Recent</button>
      <button class="subtab-btn ${SState.savedTab === "subs" ? "active" : ""}" onclick="SState.savedTab='subs';renderSSaved()">📅 Monthly Plans</button>
    </div>
    <div class="stack">${content}</div>
  `;
}

// ==========================================================================
// 5. PROFILE SCREEN (Budget Tracker, Meal Pause, Account)
// ==========================================================================
function renderSProfile() {
  const active = getActiveStudent();
  const user = getDemoOrActiveStudent();
  const budget = DB.getBudget();
  const pauses = DB.getPauses({ studentId: user.id });
  const subMess = DB.getMessById(user.subscribedMessId || "mess-01") || DB.getMesses()[0];
  const barClass = budget.pct >= 90 ? "red" : budget.pct >= 70 ? "amber" : "green";

  // Private Nutrition Intake (strictly scoped to user.id)
  const myIntake = DB.getMyIntake(user.id);
  const today = todayISO();
  const todayLogs = myIntake.filter((r) => r.date === today);
  const todayNut = computeMealNutrition(
    todayLogs.map((r) => ({ _precomputed: _intakeToComputed(r) })),
    todayLogs.map(_intakeMultiplier)
  );
  const metricField = NUTRIENT_FIELDS.find((f) => f.key === SState.weeklyMetric) || NUTRIENT_FIELDS[0];
  const dailyPoints = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const lbl = d.toLocaleDateString("en-US", { weekday: "short" }).slice(0, 3);
    const dayLogs = myIntake.filter((r) => r.date === iso);
    if (!dayLogs.length) {
      dailyPoints.push({ label: lbl, date: iso, value: 0, incomplete: false });
    } else {
      const dn = computeMealNutrition(
        dayLogs.map((r) => ({ _precomputed: _intakeToComputed(r) })),
        dayLogs.map(_intakeMultiplier)
      );
      dailyPoints.push({ label: lbl, date: iso, value: dn.totals[metricField.key], incomplete: dn.status[metricField.key] === "partial" });
    }
  }

  document.getElementById("screen-profile").innerHTML = `
    <div class="card">
      <div class="flex-between flex-wrap">
        <div>
          <h2>${escapeHTML(user.name)}</h2>
          <p class="text-sm text-muted">${escapeHTML(user.college || "Student")} · ${escapeHTML(user.hostel || "")}</p>
          ${active ? `
            <div class="badge-row mt-1">
              <span class="badge ${active.emailVerified ? "badge-veg" : "badge-both"}">
                ${active.emailVerified ? "✓ Email verified" : "⚠️ Email unverified"}
              </span>
            </div>
          ` : ""}
        </div>
        ${active ? `<button class="btn btn-secondary btn-sm" onclick="logoutAll()">${t("nav_logout")}</button>` : `<button class="btn btn-primary btn-sm" onclick="openAuthSheet('student','login')">${t("nav_login")}</button>`}
      </div>
      ${active && !active.emailVerified ? `
        <button type="button" class="btn btn-outline btn-sm btn-block mt-1" onclick="triggerEmailVerify()">📧 Send Verification Email</button>
      ` : ""}
    </div>

    <!-- Push Notifications Card -->
    <div class="card">
      <div class="flex-between flex-wrap mb-1">
        <h3>🔔 Menu &amp; Wait Alerts</h3>
        <span class="badge ${DB.getCapabilities().pushConfigured ? "badge-veg" : "badge-muted"}">
          ${DB.getCapabilities().pushConfigured ? "Web Push Active" : "Foreground Alerts"}
        </span>
      </div>
      <p class="text-xs text-muted mb-1">Get notified when messes update today's menu or waiting time.${DB.getCapabilities().pushConfigured ? "" : " Background push activates once VAPID keys are set in Netlify env."}</p>
      <div class="btn-row">
        <button type="button" class="btn btn-secondary btn-sm" onclick="enableBrowserNotifications()">🔔 Enable Browser Alerts</button>
        ${active ? `<button type="button" class="btn btn-outline btn-sm" onclick="sendTestPushClick()">Test Push</button>` : ""}
      </div>
    </div>

    <!-- Private Nutrition Intake & Weekly Chart -->
    <div class="card" id="nutritionIntakeCard">
      <div class="flex-between flex-wrap mb-1">
        <h3>🥗 My Nutrition Intake</h3>
        <span class="badge badge-muted">🔒 Private</span>
      </div>
      <p class="text-xs text-muted mb-2">
        ${active
          ? `Records are private to <strong>${escapeHTML(user.name)}</strong>. In Supabase mode, Row Level Security enforces strict per-student privacy.`
          : `Guest demo profile (<code>student-01</code>). Log in with your own student account to keep a separate private intake log.`}
      </p>

      ${todayLogs.length ? `
        ${renderNutritionGridHTML(todayNut.totals, todayNut.status, {
          title: `Today's Intake (${todayLogs.length} item${todayLogs.length === 1 ? "" : "s"})`,
          isIncomplete: todayNut.isIncomplete,
          missingNutrients: todayNut.missingNutrients
        })}
      ` : `
        <div class="notice notice-info text-sm mb-2">No meals logged for today yet. Tap <strong>"I ate this"</strong> on Today's Menu to track your nutrition!</div>
      `}

      ${_lastDeletedIntake && _lastDeletedIntake.studentId === user.id ? `
        <div class="notice notice-warn flex-between flex-wrap mt-1 mb-1" style="gap:8px;">
          <span class="text-xs">Removed <strong>${escapeHTML(_lastDeletedIntake.itemName)}</strong></span>
          <button type="button" class="btn btn-secondary btn-sm" onclick="undoLastDeleteIntake()">↩ Undo</button>
        </div>
      ` : ""}

      <div class="flex-between mt-2 mb-1">
        <strong class="text-sm">Logged Meals (recent)</strong>
        <button type="button" class="btn btn-primary btn-sm" onclick="goStudentScreen('today')">+ Log Meal</button>
      </div>
      <div class="stack-sm">
        ${myIntake.slice(0, 8).map((r) => {
          const comp = _intakeToComputed(r);
          const mult = _intakeMultiplier(r);
          const cal = comp.values.energy_kcal != null ? `${Math.round(comp.values.energy_kcal * mult)} kcal` : "kcal N/A";
          const prot = comp.values.protein_g != null ? `${(comp.values.protein_g * mult).toFixed(1)} g prot` : "prot N/A";
          return `
            <div class="card-soft">
              <div class="flex-between flex-wrap">
                <strong class="text-sm">${escapeHTML(r.itemName)}</strong>
                <span class="text-xs fw-700 text-accent">${cal} · ${prot}</span>
              </div>
              <div class="text-xs text-muted mt-1">
                ${escapeHTML(r.date)} · ${escapeHTML(r.meal)} · ${r.servings} serving${r.servings === 1 ? "" : "s"}${r.extraHelpings > 0 ? ` + ${r.extraHelpings} extra` : ""} (${Math.round(comp.grams * mult)} g)
              </div>
              <div class="btn-row mt-1">
                <button type="button" class="btn btn-secondary btn-sm" onclick="openEditIntakeSheet('${escapeHTML(r.id)}')">Edit</button>
                <button type="button" class="btn btn-danger btn-sm" onclick="removeIntakeRecord('${escapeHTML(r.id)}')">Undo / Remove</button>
              </div>
            </div>
          `;
        }).join("") || `<p class="text-xs text-muted">Nothing logged yet.</p>`}
      </div>

      <div class="divider"></div>
      <div class="flex-between flex-wrap mb-1" style="gap:8px;">
        <h4 class="text-sm">📈 Weekly Intake Chart (7 days)</h4>
        <select class="select" style="width:auto;min-width:140px;padding:8px 10px;" onchange="SState.weeklyMetric=this.value;renderSProfile()">
          ${NUTRIENT_FIELDS.map((f) => `<option value="${f.key}" ${f.key === metricField.key ? "selected" : ""}>${escapeHTML(f.label)} (${escapeHTML(f.unit)})</option>`).join("")}
        </select>
      </div>
      ${renderWeeklyNutritionChartSVG(dailyPoints, metricField)}
    </div>

    <!-- Budget Tracker -->
    <div class="card">
      <div class="flex-between mb-1">
        <h3>💰 ${t("budget_tracker")}</h3>
        <button class="chip-btn" style="min-height:38px;" onclick="editBudgetTarget()">Edit limit</button>
      </div>
      <div class="grid-3">
        <div class="stat-box"><div class="s-val" style="font-size:1.15rem;">${money(budget.weeklySpent)}</div><div class="s-lbl">Last 7 days</div></div>
        <div class="stat-box"><div class="s-val text-accent" style="font-size:1.15rem;">${money(budget.spent)}</div><div class="s-lbl">This month</div></div>
        <div class="stat-box"><div class="s-val text-green" style="font-size:1.15rem;">${money(budget.remaining)}</div><div class="s-lbl">Left</div></div>
      </div>
      <div class="bar-bg mt-2"><div class="bar-fill ${barClass}" style="width:${budget.pct}%"></div></div>
      <div class="flex-between text-xs text-muted mt-1"><span>${budget.pct}% used</span><span>Limit: ${money(budget.target)}</span></div>

      <button class="btn btn-primary btn-block mt-2" onclick="openAddExpenseSheet()">+ Add Meal Expense</button>
      <div class="stack-sm mt-2">
        ${budget.expenses.slice(0, 6).map((ex) => `
          <div class="card-soft flex-between">
            <div>
              <strong class="text-sm">${escapeHTML(ex.messName)}</strong>
              <div class="text-xs text-muted">${escapeHTML(ex.date)} · ${escapeHTML(ex.meal)}${ex.note ? " · " + escapeHTML(ex.note) : ""}</div>
            </div>
            <div style="display:flex;align-items:center;gap:8px;">
              <strong>${money(ex.amount)}</strong>
              <button class="icon-btn" style="min-width:36px;min-height:36px;" onclick="DB.deleteExpense('${ex.id}');renderSProfile()">✕</button>
            </div>
          </div>
        `).join("") || `<p class="text-sm text-muted">No expenses logged yet.</p>`}
      </div>
    </div>

    <!-- Meal Pause -->
    <div class="card">
      <h3>⏸️ ${t("meal_pause")}</h3>
      <p class="text-sm text-muted mt-1">Going home? Mark days away at <strong>${escapeHTML(subMess.name)}</strong>.</p>
      <div class="notice mt-1 text-sm">
        ${subMess.pauseRules && subMess.pauseRules.allowed
          ? `Allowed before ${subMess.pauseRules.deadlineHoursBefore} hrs · Benefit: <strong>${subMess.pauseRules.benefit === "credit" ? "Meal credit" : "Extra days"}</strong> (${escapeHTML(subMess.pauseRules.note || "")})`
          : "This mess does not allow meal pauses."}
      </div>
      ${subMess.pauseRules && subMess.pauseRules.allowed ? `<button class="btn btn-secondary btn-block mt-1" onclick="openMealPauseSheet('${subMess.id}')">Request Meal Pause</button>` : ""}
      <div class="stack-sm mt-1">
        ${pauses.map((p) => `
          <div class="card-soft flex-between">
            <span class="text-sm">${escapeHTML(p.fromDate)} → ${escapeHTML(p.toDate)} (${p.days}d)</span>
            <span class="badge ${p.status === "approved" ? "badge-veg" : p.status === "rejected" ? "badge-nonveg" : "badge-both"}">${escapeHTML(p.status)}</span>
          </div>
        `).join("")}
      </div>
    </div>

    <!-- Back to Landing Page (NO portal switching link!) -->
    <div class="btn-row">
      <a href="index.html" class="btn btn-secondary">🏠 Landing Page</a>
      ${active ? `<button class="btn btn-danger" onclick="logoutAll()">${t("nav_logout")}</button>` : ""}
    </div>
  `;
}

function editBudgetTarget() {
  const cur = DB.getBudget().target;
  const val = prompt("Set monthly food budget (₹):", cur);
  if (val !== null && Number(val) > 0) {
    DB.setBudgetTarget(Number(val));
    renderSProfile();
    showToast("Monthly budget updated!", "success");
  }
}

function openAddExpenseSheet() {
  const messOpts = DB.getMesses().map((m) => `<option value="${escapeHTML(m.name)}">`).join("");
  openSheet({
    id: "expSheet",
    title: "Add Meal Expense",
    onBack: () => closeSheet("expSheet"),
    bodyHTML: `
      <form onsubmit="submitExpense(event)">
        <div class="field"><label>Mess Name</label><input id="exMess" class="input" list="exList" required /><datalist id="exList">${messOpts}</datalist></div>
        <div class="form-2col">
          <div class="field"><label>Meal</label><select id="exMeal" class="select"><option>breakfast</option><option selected>lunch</option><option>snacks</option><option>dinner</option></select></div>
          <div class="field"><label>Amount (₹)</label><input id="exAmt" class="input" type="number" inputmode="numeric" min="1" required /></div>
        </div>
        <div class="form-2col">
          <div class="field"><label>Date</label><input id="exDate" class="input" type="date" value="${todayISO()}" required /></div>
          <div class="field"><label>Note</label><input id="exNote" class="input" placeholder="Optional" /></div>
        </div>
        <button type="submit" class="btn btn-primary btn-block">Save Expense</button>
      </form>
    `
  });
}

function submitExpense(e) {
  e.preventDefault();
  DB.addExpense({
    messName: document.getElementById("exMess").value.trim(),
    meal: document.getElementById("exMeal").value,
    amount: Number(document.getElementById("exAmt").value),
    date: document.getElementById("exDate").value,
    note: document.getElementById("exNote").value.trim()
  });
  closeSheet("expSheet");
  showToast("Expense saved!", "success");
  renderSProfile();
}

function openMealPauseSheet(messId) {
  const mess = DB.getMessById(messId);
  openSheet({
    id: "pauseSheet",
    title: `Pause Meals · ${escapeHTML(mess.name)}`,
    onBack: () => closeSheet("pauseSheet"),
    bodyHTML: `
      <form onsubmit="submitMealPause(event,'${messId}')">
        <div class="form-2col">
          <div class="field"><label>From date</label><input id="mpFrom" class="input" type="date" value="${todayISO()}" required /></div>
          <div class="field"><label>To date</label><input id="mpTo" class="input" type="date" value="${todayISO()}" required /></div>
        </div>
        <p class="text-xs text-muted mb-2">Benefit: ${mess.pauseRules.benefit === "credit" ? "Meal credit" : "Extra days"}. Subject to owner approval.</p>
        <button type="submit" class="btn btn-primary btn-block">Submit Pause Request</button>
      </form>
    `
  });
}

function submitMealPause(e, messId) {
  e.preventDefault();
  const fromDate = document.getElementById("mpFrom").value;
  const toDate = document.getElementById("mpTo").value;
  if (toDate < fromDate) { showToast("End date must be after start date.", "error"); return; }
  const days = Math.max(1, Math.round((new Date(toDate) - new Date(fromDate)) / 86400000) + 1);
  const user = getDemoOrActiveStudent();
  const mess = DB.getMessById(messId);
  DB.addPause({ messId, studentId: user.id, studentName: user.name, fromDate, toDate, days, benefit: mess.pauseRules.benefit });
  closeSheet("pauseSheet");
  showToast(`Pause requested for ${days} day(s)!`, "success");
  renderSProfile();
}

// ==========================================================================
// 6. MESS DETAILS SHEET (Timings, FSSAI, Kitchen Photos, Menu, Book, Review)
// ==========================================================================
function openMessDetailSheet(messId, onBack = null) {
  const m = DB.getMessById(messId);
  if (!m) return;
  DB.incrementMessVisit(messId);
  DB.addRecent(messId);

  const st = getMessOpenStatus(m);
  const wait = getVisibleWaitTime(m);
  const activeStudent = getActiveStudent();
  const canReview = activeStudent ? DB.canStudentReviewMess(activeStudent.id, messId) : false;
  const todayPhoto = getTodaysMealPhoto(m, "lunch") || getTodaysMealPhoto(m, "breakfast") || getTodaysMealPhoto(m, "dinner");
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(m.mapCoords || m.address)}`;
  const modes = Array.isArray(m.serviceModes) && m.serviceModes.length ? m.serviceModes : ["dine-in", "takeaway"];

  const body = `
    <img src="${escapeHTML(todayPhoto ? todayPhoto.url : m.coverImage)}" alt="${escapeHTML(m.name)}" class="photo-preview mb-1" />
    ${todayPhoto ? `<p class="text-xs text-muted mb-1">📸 Today's meal photo uploaded ${escapeHTML(todayPhoto.date)} at ${escapeHTML(todayPhoto.time)}</p>` : ""}

    <div class="badge-row mb-1">
      <span class="badge ${m.category === "veg" ? "badge-veg" : m.category === "non-veg" ? "badge-nonveg" : "badge-both"}">${m.category === "veg" ? t("pure_veg") : m.category === "non-veg" ? t("non_veg") : t("both")}</span>
      <span class="badge ${st.badgeClass}">${escapeHTML(st.label)}</span>
      <span class="rating-pill">★ ${m.rating || "New"} (${m.reviewCount || 0})</span>
      ${wait ? `<span class="badge badge-blue">⏱️ ${escapeHTML(wait.label)} (${wait.ageMin}m ago)</span>` : ""}
    </div>

    <div class="badge-row mb-1">${renderServiceModeBadges(m)}</div>
    <p class="text-xs text-muted mb-1">
      ${modes.includes("takeaway") ? `🥡 Takeaway ready in ~${m.takeawayPrepMin || 10} min` : ""}
      ${modes.includes("takeaway") && modes.includes("delivery") ? " · " : ""}
      ${modes.includes("delivery") ? `🛵 Delivery: ${m.deliveryFee > 0 ? money(m.deliveryFee) : "Free"} (~${m.deliveryTimeMin || 30} min)` : ""}
    </p>

    <p class="text-sm text-muted mb-1">📍 ${escapeHTML(m.address)} (${m.distanceKm} km)</p>
    <p class="text-sm mb-2">${escapeHTML(m.description)}</p>

    <div class="btn-row mb-2">
      <a class="btn btn-secondary btn-sm" href="tel:${escapeHTML(m.contactPhone)}">📞 Call Owner</a>
      <a class="btn btn-secondary btn-sm" href="${mapsUrl}" target="_blank" rel="noopener">🗺️ Open Map</a>
      <button class="btn btn-outline btn-sm" onclick="addToBattle('${m.id}')">⚖️ Compare</button>
    </div>

    <!-- Timings -->
    <div class="card-soft mb-2">
      <strong>🕒 Timings &amp; Weekly Holiday</strong>
      <div class="text-sm text-muted mt-1">
        Open: ${m.timings.open} – ${m.timings.close} · Off: ${escapeHTML(m.timings.weeklyHoliday || "None")}<br/>
        B: ${m.timings.breakfast.start}–${m.timings.breakfast.end} · L: ${m.timings.lunch.start}–${m.timings.lunch.end}<br/>
        S: ${m.timings.snacks.start}–${m.timings.snacks.end} · D: ${m.timings.dinner.start}–${m.timings.dinner.end}
      </div>
    </div>

    <!-- Pricing -->
    <div class="grid-3 mb-2">
      <div class="stat-box"><div class="s-val" style="font-size:1.1rem;">${money(m.pricing.perPlate)}</div><div class="s-lbl">Per Plate</div></div>
      <div class="stat-box"><div class="s-val" style="font-size:1.1rem;">${money(m.pricing.weekly)}</div><div class="s-lbl">Weekly</div></div>
      <div class="stat-box"><div class="s-val text-accent" style="font-size:1.1rem;">${money(m.pricing.monthly)}</div><div class="s-lbl">Monthly</div></div>
    </div>

    <!-- Hygiene & Trust (Honest FSSAI label: owner-provided unless admin checked!) -->
    <div class="card-soft mb-2">
      <div class="flex-between flex-wrap">
        <strong>🛡️ Hygiene &amp; FSSAI</strong>
        <span class="badge ${m.fssaiStatus === "verified" ? "badge-veg" : "badge-both"}">
          ${m.fssaiStatus === "verified" ? t("fssai_admin_checked") : t("fssai_owner_provided")}
        </span>
      </div>
      <div class="text-sm text-muted mt-1">FSSAI No.: <strong>${escapeHTML(m.fssaiNumber || "Not provided")}</strong></div>
      ${m.kitchenPhotos && m.kitchenPhotos.length ? `
        <div class="mt-1">
          ${m.kitchenPhotos.map((kp) => `
            <img src="${escapeHTML(kp.url)}" alt="Kitchen photo" class="photo-preview mt-1" loading="lazy" />
            <div class="text-xs text-muted">Uploaded: ${escapeHTML(kp.date)}${kp.note ? " · " + escapeHTML(kp.note) : ""}</div>
          `).join("")}
        </div>
      ` : `<div class="text-xs text-muted mt-1">No kitchen photos uploaded yet.</div>`}
    </div>

    <!-- Today's Menu -->
    <div class="notice notice-warn text-xs mb-2">⚠️ ${t("allergy_warning")}</div>
    <h4 class="mb-1">📋 Today's Menu</h4>
    ${["breakfast", "lunch", "snacks", "dinner"].map((slot) => {
      const items = (m.menu && m.menu[slot]) || [];
      if (!items.length) return "";
      const mp = getTodaysMealPhoto(m, slot);
      const slotNut = computeMealNutrition(items);
      return `
        <div class="card-soft mb-1">
          <div class="flex-between mb-1"><strong style="text-transform:capitalize;">${slot}</strong>${mp ? `<span class="text-xs text-muted">📸 Today ${escapeHTML(mp.time)}</span>` : ""}</div>
          ${mp ? `<img src="${escapeHTML(mp.url)}" alt="Today's ${slot}" class="photo-preview mb-1" loading="lazy" />` : ""}
          <details class="mb-1">
            <summary style="cursor:pointer;list-style:none;">
              <div class="flex-between text-xs"><strong class="text-accent">📊 Meal total (${slot}) ▾</strong><span class="badge ${slotNut.isIncomplete ? "badge-both" : "badge-veg"}">${slotNut.isIncomplete ? "Incomplete" : "Complete"}</span></div>
              ${renderNutritionGridHTML(slotNut.totals, slotNut.status, { compact: true, isIncomplete: slotNut.isIncomplete, missingNutrients: slotNut.missingNutrients })}
            </summary>
            <div class="mt-1">${renderNutritionGridHTML(slotNut.totals, slotNut.status, { title: `Full ${slot} meal`, isIncomplete: slotNut.isIncomplete, missingNutrients: slotNut.missingNutrients })}</div>
          </details>
          ${items.map((it) => {
            const itNut = computeItemNutrition(it);
            return `
            <div style="padding:6px 0;border-bottom:1px solid var(--border);">
              <div class="flex-between text-sm">
                <span>${it.veg ? "🌱" : "🍗"} <strong>${escapeHTML(it.name)}</strong></span>
                <strong>${it.price > 0 ? money(it.price) : "Incl."}</strong>
              </div>
              <div class="text-xs text-muted">⚖️ ${it.servingWeight} ${escapeHTML(it.unit)} (${escapeHTML(itNut.conversionFormula)}) · ${it.available ? `~${estimateServingsLeft(it)} left` : `<span class="text-red">Unavailable</span>`}${it.jain ? " · Jain" : ""}</div>
              <div class="badge-row mt-1">${renderNutritionSourceBadge(itNut.source, itNut.sourceLabel)}${renderExtraHelpingBadge(it)}</div>
              ${renderNutritionGridHTML(itNut.values, {}, { compact: true, isIncomplete: itNut.isIncomplete, missingNutrients: _missingNutrientLabels(itNut.missingKeys) })}
              <button type="button" class="btn btn-secondary btn-sm mt-1" onclick="openLogIntakeSheet('${m.id}','${slot}','${escapeHTML(it.id)}',null,() => { closeSheet('intakeSheet'); openMessDetailSheet('${m.id}'); })">🍽️ I ate this</button>
            </div>
          `;
          }).join("")}
        </div>
      `;
    }).join("")}

    <!-- Reviews (Strictly gated!) -->
    <div class="divider"></div>
    <div class="flex-between mb-1">
      <h4>⭐ Reviews (${(m.reviews || []).length})</h4>
      ${canReview ? `<button class="btn btn-outline btn-sm" onclick="openReviewSheet('${m.id}')">Write Review</button>` : ""}
    </div>
    ${!canReview ? `<p class="text-xs text-muted mb-1">🔒 Only a registered student with a completed booking or scanned QR pass at this mess can write a review.</p>` : ""}
    <div class="stack-sm">
      ${(m.reviews || []).map((r) => `
        <div class="card-soft">
          <div class="flex-between"><strong>${escapeHTML(r.studentName)}</strong><span class="rating-pill">${r.rating}★</span></div>
          <div class="text-xs text-muted">Taste ${r.taste} · Qty ${r.quantity} · Hygiene ${r.hygiene} · Service ${r.service} · Value ${r.value}</div>
          <p class="text-sm mt-1">${escapeHTML(r.comment)}</p>
          ${r.ownerReply ? `<div class="notice mt-1 text-xs"><strong>Owner reply:</strong> ${escapeHTML(r.ownerReply)}</div>` : ""}
        </div>
      `).join("") || `<p class="text-sm text-muted">No reviews yet.</p>`}
    </div>
  `;

  openSheet({
    id: "detailSheet",
    title: escapeHTML(m.name),
    bodyHTML: body,
    onBack: onBack || (() => closeSheet("detailSheet")),
    footerHTML: `<button class="btn btn-primary btn-block" onclick="openBookSheet('${m.id}', () => { closeSheet('bookSheet'); openMessDetailSheet('${m.id}'); })">🎟️ ${t("book_meal")} (Get QR Pass)</button>`
  });
}

function openBookSheet(messId, onBack = null) {
  const m = DB.getMessById(messId);
  const u = getDemoOrActiveStudent();
  const modes = Array.isArray(m.serviceModes) && m.serviceModes.length ? m.serviceModes : ["dine-in", "takeaway"];
  const defaultMode = modes[0];
  const wait = getVisibleWaitTime(m);

  openSheet({
    id: "bookSheet",
    title: `Book · ${escapeHTML(m.name)}`,
    onBack: onBack || (() => closeSheet("bookSheet")),
    bodyHTML: `
      <form onsubmit="submitBooking(event,'${messId}')">
        <div class="field"><label>Choose Service Portal</label>
          <div class="mode-portal-grid" style="grid-template-columns:repeat(${modes.length}, 1fr);">
            ${modes.map((id) => {
              const meta = getServiceModeMeta(id);
              const sub = id === "delivery" ? (m.deliveryFee > 0 ? `+${money(m.deliveryFee)}` : "Free") : id === "takeaway" ? `~${m.takeawayPrepMin || 10}m` : (wait ? wait.label : "Walk-in");
              return `
                <button type="button" class="mode-portal-card bkModeBtn ${id === defaultMode ? "active" : ""}" data-mode="${id}" onclick="selectBookingMode('${id}', '${m.id}')">
                  <span class="m-ico">${meta.icon}</span>
                  <span>${escapeHTML(meta.label)}</span>
                  <span class="m-sub">${escapeHTML(sub)}</span>
                </button>
              `;
            }).join("")}
          </div>
          <input type="hidden" id="bkMode" value="${defaultMode}" />
        </div>
        <div id="bkDeliveryAddrWrap" class="field ${defaultMode === "delivery" ? "" : "hidden"}">
          <label>Delivery Address / Hostel Room</label>
          <input id="bkAddr" class="input" value="${escapeHTML(u.hostel || "")}" placeholder="Hostel block & room number" />
        </div>
        <div class="field"><label>Meal</label>
          <select id="bkMeal" class="select" onchange="updateBookingTotal('${m.id}')">
            <option value="breakfast">Breakfast (${money(m.pricing.breakfast)})</option>
            <option value="lunch" selected>Lunch (${money(m.pricing.lunch)})</option>
            <option value="dinner">Dinner (${money(m.pricing.dinner)})</option>
          </select>
        </div>
        <div class="form-2col">
          <div class="field"><label>Date</label><input id="bkDate" class="input" type="date" value="${todayISO()}" required /></div>
          <div class="field"><label>Your Name</label><input id="bkName" class="input" value="${escapeHTML(u.name)}" required /></div>
        </div>
        <div class="field"><label>Phone</label><input id="bkPhone" class="input" type="tel" inputmode="tel" value="${escapeHTML(u.phone || "")}" required /></div>
        <div class="field"><label>Payment Method</label>
          <select id="bkPayMethod" class="select">
            <option value="${defaultMode === "delivery" ? "cod" : "pay_at_mess"}">💵 ${defaultMode === "delivery" ? "Cash on Delivery (COD)" : "Pay at Mess Counter"}</option>
            ${DB.getCapabilities().paymentConfigured
              ? `<option value="online">💳 Pay Online (UPI / Card via Razorpay)</option>`
              : `<option value="online_disabled" disabled>💳 Online UPI / Card (add RAZORPAY keys in Netlify)</option>`}
          </select>
        </div>
        <div class="notice notice-info mb-2" id="bkTotalNote">Total: <strong>${money((m.pricing.lunch || m.pricing.perPlate) + (defaultMode === "delivery" ? Number(m.deliveryFee || 0) : 0))}</strong></div>
        <div class="btn-row">
          <button type="button" class="btn btn-secondary" onclick="${onBack ? "document.getElementById('bookSheet_backBtn').click()" : "closeSheet('bookSheet')"}">${t("back")}</button>
          <button type="submit" class="btn btn-primary" style="flex:1;">Confirm &amp; Get QR Pass</button>
        </div>
      </form>
    `
  });
}

function selectBookingMode(mode, messId) {
  document.getElementById("bkMode").value = mode;
  document.querySelectorAll(".bkModeBtn").forEach((b) => b.classList.toggle("active", b.dataset.mode === mode));
  const wrap = document.getElementById("bkDeliveryAddrWrap");
  if (wrap) wrap.classList.toggle("hidden", mode !== "delivery");
  updateBookingTotal(messId);
}

function updateBookingTotal(messId) {
  const m = DB.getMessById(messId);
  const meal = document.getElementById("bkMeal").value;
  const mode = document.getElementById("bkMode").value;
  const base = Number(m.pricing[meal] || m.pricing.perPlate);
  const fee = mode === "delivery" ? Number(m.deliveryFee || 0) : 0;
  const note = document.getElementById("bkTotalNote");
  if (note) note.innerHTML = `Total (${escapeHTML(getServiceModeMeta(mode).label)}): <strong>${money(base + fee)}</strong>${fee ? ` (includes ${money(fee)} delivery fee)` : ""}`;
}

async function submitBooking(e, messId) {
  e.preventDefault();
  const u = getActiveStudent();
  if (!u) {
    showToast("Log in as a student to book a meal & get a QR pass.", "info");
    openAuthSheet("student", "login");
    return;
  }
  const m = DB.getMessById(messId);
  const meal = document.getElementById("bkMeal").value;
  const orderMode = document.getElementById("bkMode").value || "dine-in";
  const deliveryAddress = orderMode === "delivery" ? (document.getElementById("bkAddr").value.trim()) : "";
  if (orderMode === "delivery" && !deliveryAddress) {
    showToast("Please enter delivery address / hostel room.", "error");
    return;
  }
  const base = Number(m.pricing[meal] || m.pricing.perPlate);
  const fee = orderMode === "delivery" ? Number(m.deliveryFee || 0) : 0;
  const amount = base + fee;
  const payMethodEl = document.getElementById("bkPayMethod");
  const chosenPay = payMethodEl ? payMethodEl.value : (orderMode === "delivery" ? "cod" : "pay_at_mess");
  try {
    const bk = await DB.createBooking({
      messId: m.id,
      messName: m.name,
      studentId: u.id,
      studentName: document.getElementById("bkName").value.trim(),
      studentPhone: document.getElementById("bkPhone").value.trim(),
      planType: "Single Meal",
      mealType: meal,
      orderMode,
      deliveryAddress,
      date: document.getElementById("bkDate").value,
      amount,
      paymentMethod: chosenPay === "cod" ? "cod" : "pay_at_mess"
    });
    if (chosenPay === "online" && DB.getCapabilities().paymentConfigured) {
      const ord = await DB.createPaymentOrder({ messId: m.id, mealType: meal, orderMode });
      await launchRazorpayCheckout(ord, bk, u, m.name);
    }
    DB.addExpense({ messName: m.name, meal, amount, date: bk.date, note: `${getServiceModeMeta(orderMode).label} · ${bk.passCode}` });
    closeSheet("bookSheet");
    closeSheet("detailSheet");
    closeSheet("smartPickSheet");
    showToast(`Booked (${getServiceModeMeta(orderMode).label})! Pass code: ${bk.passCode}`, "success");
    SState.savedTab = "passes";
    goStudentScreen("saved");
  } catch (err) {
    showToast(err.message, "error");
  }
}

async function triggerEmailVerify() {
  try {
    const res = await DB.requestEmailVerify();
    showToast(res.message || (res.sent ? "Verification email sent!" : "Check email settings."), res.sent ? "success" : "info");
  } catch (err) {
    showToast(err.message, "error");
  }
}

async function sendTestPushClick() {
  try {
    const res = await DB.testPush();
    showToast(res.configured ? `Sent ${res.sent} push alert(s)!` : res.message, res.configured ? "success" : "info");
  } catch (err) {
    showToast(err.message, "error");
  }
}

function launchRazorpayCheckout(ord, bk, user, messName) {
  return new Promise((resolve, reject) => {
    const openRzp = () => {
      const rzp = new window.Razorpay({
        key: ord.keyId,
        amount: ord.amountPaise,
        currency: ord.currency,
        name: "NutriSpot",
        description: `${messName} (${bk.passCode})`,
        order_id: ord.orderId,
        prefill: { name: user.name, email: user.email, contact: user.phone },
        handler: async (resp) => {
          try {
            await DB.verifyPayment({ ...resp, bookingId: bk.id });
            showToast("Online payment verified!", "success");
            resolve(true);
          } catch (err) { reject(err); }
        },
        modal: { ondismiss: () => resolve(false) }
      });
      rzp.open();
    };
    if (window.Razorpay) return openRzp();
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = openRzp;
    s.onerror = () => reject(new Error("Could not load Razorpay Checkout."));
    document.head.appendChild(s);
  });
}

function openReviewSheet(messId) {
  const m = DB.getMessById(messId);
  const sel = (id) => `<select id="${id}" class="select"><option value="5">5 ★</option><option value="4" selected>4 ★</option><option value="3">3 ★</option><option value="2">2 ★</option><option value="1">1 ★</option></select>`;
  openSheet({
    id: "reviewSheet",
    title: `Review · ${escapeHTML(m.name)}`,
    onBack: () => { closeSheet("reviewSheet"); openMessDetailSheet(messId); },
    bodyHTML: `
      <form onsubmit="submitReview(event,'${messId}')">
        <div class="form-2col">
          <div class="field"><label>Taste</label>${sel("rvTaste")}</div>
          <div class="field"><label>Quantity</label>${sel("rvQty")}</div>
          <div class="field"><label>Hygiene</label>${sel("rvHyg")}</div>
          <div class="field"><label>Service</label>${sel("rvSvc")}</div>
        </div>
        <div class="field"><label>Value for money</label>${sel("rvVal")}</div>
        <div class="field"><label>Comment</label><textarea id="rvComment" class="textarea" required placeholder="Share honest feedback..."></textarea></div>
        <button type="submit" class="btn btn-primary btn-block">Submit Verified Review</button>
      </form>
    `
  });
}

async function submitReview(e, messId) {
  e.preventDefault();
  const u = getActiveStudent();
  if (!u) { openAuthSheet("student", "login"); return; }
  try {
    await DB.addReview(messId, {
      studentId: u.id,
      studentName: u.name,
      taste: Number(document.getElementById("rvTaste").value),
      quantity: Number(document.getElementById("rvQty").value),
      hygiene: Number(document.getElementById("rvHyg").value),
      service: Number(document.getElementById("rvSvc").value),
      value: Number(document.getElementById("rvVal").value),
      comment: document.getElementById("rvComment").value.trim()
    });
    closeSheet("reviewSheet");
    showToast("Verified review posted!", "success");
    openMessDetailSheet(messId);
  } catch (err) {
    showToast(err.message, "error");
  }
}

function openNotificationsSheet() {
  const notifs = DB.getNotifications();
  DB.markAllNotificationsRead();
  const dot = document.getElementById("notifDot");
  if (dot) dot.classList.add("hidden");
  openSheet({
    id: "notifSheet",
    title: "🔔 Updates & Alerts",
    onBack: () => closeSheet("notifSheet"),
    bodyHTML: notifs.length ? notifs.map((n) => `
      <div class="card-soft mb-1">
        <strong>${escapeHTML(n.title)}</strong>
        <p class="text-sm text-muted">${escapeHTML(n.body)}</p>
        <div class="text-xs text-muted">${timeAgoText(n.time)}</div>
      </div>
    `).join("") : `<div class="empty-state"><p>No notifications yet.</p></div>`
  });
}

// ==========================================================================
// 7. "I ATE THIS" INTAKE LOG SHEET (Add & Edit, Servings + Extra Helpings)
// ==========================================================================
let _intakeDraft = null;

function openLogIntakeSheet(messId, meal, itemId, existingRecord = null, onBack = null) {
  let item = null, mess = null;
  if (existingRecord) {
    _intakeDraft = { ...existingRecord, isEdit: true };
  } else {
    mess = DB.getMessById(messId);
    if (!mess) return;
    item = (mess.menu && mess.menu[meal] || []).find((i) => i.id === itemId);
    if (!item) return;
    _intakeDraft = {
      isEdit: false,
      id: null,
      date: todayISO(),
      meal,
      messId: mess.id,
      messName: mess.name,
      itemId: item.id,
      itemName: item.name,
      servingWeight: item.servingWeight,
      unit: item.unit,
      mlDensity: item.mlDensity ?? null,
      gramsPerPiece: item.gramsPerPiece ?? null,
      indbCode: item.indbCode ?? null,
      nutritionSource: item.nutritionSource || (item.indbCode ? "indb" : "missing"),
      aiPer100g: item.aiPer100g || null,
      aiIngredients: item.aiIngredients || [],
      extraHelpingState: getExtraHelpingState(item),
      extraSabjiNote: item.extraSabjiNote || "",
      servings: 1,
      extraHelpings: 0
    };
  }
  renderIntakeSheet(onBack);
}

function openEditIntakeSheet(intakeId) {
  const user = getDemoOrActiveStudent();
  const rec = DB.getMyIntake(user.id).find((r) => r.id === intakeId);
  if (!rec) { showToast("Record not found.", "error"); return; }
  openLogIntakeSheet(rec.messId, rec.meal, rec.itemId, rec, null);
}

function updateIntakeLivePreview() {
  if (!_intakeDraft) return;
  const s = Math.max(0.5, Number(document.getElementById("inServings").value) || 1);
  const ex = Math.max(0, Number(document.getElementById("inExtras").value) || 0);
  _intakeDraft.servings = s;
  _intakeDraft.extraHelpings = ex;
  const comp = _intakeToComputed(_intakeDraft);
  const mult = s + ex;
  const scaled = {};
  NUTRIENT_FIELDS.forEach((f) => {
    scaled[f.key] = comp.values[f.key] != null ? comp.values[f.key] * mult : null;
  });
  const el = document.getElementById("inPreviewWrap");
  if (el) {
    el.innerHTML = renderNutritionGridHTML(scaled, {}, {
      title: `Total logged (${s} + ${ex} extra = ${mult}× serving · ${Math.round(comp.grams * mult)} g)`,
      isIncomplete: comp.isIncomplete,
      missingNutrients: _missingNutrientLabels(comp.missingKeys)
    });
  }
}

function renderIntakeSheet(onBack = null) {
  const d = _intakeDraft;
  if (!d) return;
  const comp = _intakeToComputed(d);
  const mult = Math.max(0.1, (Number(d.servings) || 1) + (Number(d.extraHelpings) || 0));
  const scaled = {};
  NUTRIENT_FIELDS.forEach((f) => { scaled[f.key] = comp.values[f.key] != null ? comp.values[f.key] * mult : null; });

  const ehNote = d.extraHelpingState
    ? renderExtraHelpingBadge({ extraHelping: d.extraHelpingState, extraSabjiNote: d.extraSabjiNote })
    : "";

  openSheet({
    id: "intakeSheet",
    title: d.isEdit ? "Edit Logged Meal" : "🍽️ I Ate This",
    onBack: onBack || (() => closeSheet("intakeSheet")),
    bodyHTML: `
      <form onsubmit="submitIntakeLog(event)">
        <div class="card-soft mb-2">
          <strong>${escapeHTML(d.itemName)}</strong>
          <div class="text-xs text-muted mt-1">${escapeHTML(d.messName)} · 📐 ${escapeHTML(comp.conversionFormula)}</div>
          <div class="badge-row mt-1">${renderNutritionSourceBadge(comp.source, comp.sourceLabel)}${ehNote}</div>
        </div>
        <div class="form-2col">
          <div class="field">
            <label>Date</label>
            <input id="inDate" class="input" type="date" value="${escapeHTML(d.date)}" required />
          </div>
          <div class="field">
            <label>Meal</label>
            <select id="inMeal" class="select">
              ${["breakfast", "lunch", "snacks", "dinner"].map((m) => `<option value="${m}" ${d.meal === m ? "selected" : ""}>${m[0].toUpperCase() + m.slice(1)}</option>`).join("")}
            </select>
          </div>
        </div>
        <div class="field">
          <label>Number of servings</label>
          <div class="chip-row mb-1">
            ${[0.5, 1, 1.5, 2].map((v) => `<button type="button" class="chip-btn" style="min-height:38px;" onclick="document.getElementById('inServings').value=${v};updateIntakeLivePreview()">${v}</button>`).join("")}
          </div>
          <input id="inServings" class="input" type="number" step="0.5" min="0.5" max="10" inputmode="decimal" value="${d.servings}" oninput="updateIntakeLivePreview()" required />
        </div>
        <div class="field">
          <label>Extra helpings (refills / extra bowls)</label>
          <div class="chip-row mb-1">
            ${[0, 1, 2, 3].map((v) => `<button type="button" class="chip-btn" style="min-height:38px;" onclick="document.getElementById('inExtras').value=${v};updateIntakeLivePreview()">+${v}</button>`).join("")}
          </div>
          <input id="inExtras" class="input" type="number" step="0.5" min="0" max="10" inputmode="decimal" value="${d.extraHelpings}" oninput="updateIntakeLivePreview()" required />
        </div>
        <div id="inPreviewWrap" class="mb-2">
          ${renderNutritionGridHTML(scaled, {}, {
            title: `Total logged (${d.servings} + ${d.extraHelpings} extra = ${mult}× serving · ${Math.round(comp.grams * mult)} g)`,
            isIncomplete: comp.isIncomplete,
            missingNutrients: _missingNutrientLabels(comp.missingKeys)
          })}
        </div>
        <p class="text-xs text-muted mb-2">🔒 Saved privately to your student account.</p>
        <div class="btn-row">
          <button type="button" class="btn btn-secondary" onclick="${onBack ? "document.getElementById('intakeSheet_backBtn').click()" : "closeSheet('intakeSheet')"}">${t("back")}</button>
          <button type="submit" class="btn btn-primary" style="flex:1;">${d.isEdit ? "Save Changes" : "Save to My Intake"}</button>
        </div>
      </form>
    `
  });
}

async function submitIntakeLog(e) {
  e.preventDefault();
  if (!_intakeDraft) return;
  const user = getActiveStudent();
  if (!user) {
    showToast("Log in as a student to save private nutrition logs.", "info");
    openAuthSheet("student", "login");
    return;
  }
  const payload = {
    studentId: user.id,
    date: document.getElementById("inDate").value,
    meal: document.getElementById("inMeal").value,
    messId: _intakeDraft.messId,
    messName: _intakeDraft.messName,
    itemId: _intakeDraft.itemId,
    itemName: _intakeDraft.itemName,
    servingWeight: _intakeDraft.servingWeight,
    unit: _intakeDraft.unit,
    mlDensity: _intakeDraft.mlDensity,
    gramsPerPiece: _intakeDraft.gramsPerPiece,
    indbCode: _intakeDraft.indbCode,
    nutritionSource: _intakeDraft.nutritionSource,
    aiPer100g: _intakeDraft.aiPer100g,
    aiIngredients: _intakeDraft.aiIngredients,
    servings: Math.max(0.5, Number(document.getElementById("inServings").value) || 1),
    extraHelpings: Math.max(0, Number(document.getElementById("inExtras").value) || 0)
  };
  try {
    if (_intakeDraft.isEdit && _intakeDraft.id) {
      await DB.updateIntake(_intakeDraft.id, user.id, payload);
      showToast("Intake entry updated in Postgres!", "success");
    } else {
      await DB.addIntake(payload);
      showToast(`Logged ${_intakeDraft.itemName} to your private intake!`, "success");
    }
    _intakeDraft = null;
    closeSheet("intakeSheet");
    renderStudentApp();
  } catch (err) {
    showToast(err.message, "error");
  }
}

async function removeIntakeRecord(id) {
  const user = getActiveStudent();
  if (!user) return;
  const existing = DB.getMyIntake(user.id).find((r) => r.id === id);
  if (!existing) return;
  try {
    await DB.deleteIntake(id);
    _lastDeletedIntake = existing;
    showToast(`Removed ${existing.itemName}. Tap Undo to restore.`, "info");
    renderSProfile();
  } catch (err) {
    showToast(err.message, "error");
  }
}

async function undoLastDeleteIntake() {
  if (!_lastDeletedIntake) return;
  const user = getActiveStudent();
  if (!user || _lastDeletedIntake.studentId !== user.id) return;
  const { id, ...rest } = _lastDeletedIntake;
  try {
    await DB.addIntake({ ...rest, id });
    _lastDeletedIntake = null;
    showToast("Restored intake record!", "success");
    renderSProfile();
  } catch (err) {
    showToast(err.message, "error");
  }
}
