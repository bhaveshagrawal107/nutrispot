// ==========================================================================
// MESSFINDER - SHARED UTILITIES (Theme, Language, Timings, Waiting Time,
// Photo Compression, QR Generator, Bottom Sheet, Stepped Auth & PWA)
// ==========================================================================

// --- 1. THEME (Dark / Light) ---
// Follows device setting on first visit; remembers user's toggle choice.
function initTheme() {
  let saved = null;
  try { saved = localStorage.getItem("messfinder_theme"); } catch (e) {}
  if (saved === "light" || saved === "dark") {
    document.documentElement.setAttribute("data-theme", saved);
  } else {
    const prefersLight = window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches;
    document.documentElement.setAttribute("data-theme", prefersLight ? "light" : "dark");
  }
  updateThemeButtonIcons();
}

function toggleTheme() {
  const current = document.documentElement.getAttribute("data-theme") || "dark";
  const next = current === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", next);
  try { localStorage.setItem("messfinder_theme", next); } catch (e) {}
  updateThemeButtonIcons();
}

function updateThemeButtonIcons() {
  const current = document.documentElement.getAttribute("data-theme") || "dark";
  document.querySelectorAll(".theme-toggle-btn").forEach((btn) => {
    btn.textContent = current === "dark" ? "☀️" : "🌙";
    btn.setAttribute("aria-label", current === "dark" ? "Switch to light mode" : "Switch to dark mode");
  });
}

// Run theme immediately so there is minimal flash
initTheme();

// --- 2. TOASTS & FORMATTING ---
function showToast(msg, type = "info") {
  let wrap = document.getElementById("toastWrap");
  if (!wrap) {
    wrap = document.createElement("div");
    wrap.id = "toastWrap";
    wrap.className = "toast-wrap";
    document.body.appendChild(wrap);
  }
  const el = document.createElement("div");
  el.className = `toast-msg ${type === "success" ? "success" : type === "error" ? "error" : ""}`;
  el.textContent = msg;
  wrap.appendChild(el);
  setTimeout(() => {
    el.style.opacity = "0";
    el.style.transition = "opacity 0.25s ease";
    setTimeout(() => el.remove(), 260);
  }, 3000);
}

function money(n) {
  return "₹" + Number(n || 0).toLocaleString("en-IN");
}

function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function nowTimeHHMM() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function timeAgoText(iso) {
  if (!iso) return "Not updated";
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs} hr ago`;
  return `${Math.round(hrs / 24)} day ago`;
}

function escapeHTML(str) {
  return String(str == null ? "" : str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// --- 3. AUTOMATIC OPEN / CLOSED / CLOSING SOON FROM TIMINGS ---
function _hhmmToMinutes(hhmm) {
  if (!hhmm || !hhmm.includes(":")) return null;
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

function getMessOpenStatus(mess) {
  const tm = mess && mess.timings;
  if (!tm) return { code: "open", label: t("open_now"), badgeClass: "badge-veg" };
  if (tm.tempClosed) {
    return { code: "closed", label: t("closed") + (tm.tempCloseReason ? ` (${tm.tempCloseReason})` : ""), badgeClass: "badge-nonveg" };
  }
  const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const todayName = dayNames[new Date().getDay()];
  if (tm.weeklyHoliday && tm.weeklyHoliday === todayName) {
    return { code: "closed", label: `${t("closed")} (${todayName} off)`, badgeClass: "badge-nonveg" };
  }
  const now = new Date();
  const nowMins = now.getHours() * 60 + now.getMinutes();
  const openMins = _hhmmToMinutes(tm.open);
  const closeMins = _hhmmToMinutes(tm.close);
  if (openMins == null || closeMins == null) return { code: "open", label: t("open_now"), badgeClass: "badge-veg" };
  if (nowMins < openMins || nowMins > closeMins) {
    return { code: "closed", label: t("closed"), badgeClass: "badge-nonveg" };
  }
  if (closeMins - nowMins <= 30) {
    return { code: "closing", label: t("closing_soon"), badgeClass: "badge-both" };
  }
  return { code: "open", label: t("open_now"), badgeClass: "badge-veg" };
}

// --- 4. WAITING TIME (Auto-hidden if more than 30 minutes old) ---
function getVisibleWaitTime(mess) {
  const w = mess && mess.waiting;
  if (!w || !w.updatedAt) return null;
  const ageMin = (Date.now() - new Date(w.updatedAt).getTime()) / 60000;
  if (ageMin > 30) return null; // Hidden after 30 minutes!
  const mins = w.mode === "queue"
    ? Math.round((Number(w.queueCount || 0) * Number(w.avgMinPerPerson || 1.5)))
    : Number(w.minutes || 0);
  const label = mins <= 0 ? t("no_wait") : mins >= 30 ? "30+ min" : `${mins} min`;
  return { minutes: mins, label, ageMin: Math.max(0, Math.round(ageMin)), updatedAt: w.updatedAt };
}

// --- 5. TODAY'S MEAL PHOTO GUARD (Never show an old photo as today's meal!) ---
function getTodaysMealPhoto(mess, meal) {
  const mp = mess && mess.mealPhotos && mess.mealPhotos[meal];
  if (!mp || !mp.url) return null;
  if (mp.date !== todayISO()) return null; // Strictly today only!
  return mp;
}

// --- 6. SERVINGS LEFT ESTIMATOR (Same unit: remaining / per serving) ---
function estimateServingsLeft(item) {
  const per = Number(item.servingWeight || 0);
  const rem = Number(item.qtyRemaining || 0);
  if (per <= 0 || rem <= 0) return 0;
  return Math.floor(rem / per);
}

// --- 7. PHOTO COMPRESSION (Small fast images for slow mobile data) ---
function compressImageFile(file, maxWidth = 640, quality = 0.65) {
  return new Promise((resolve, reject) => {
    if (!file) return reject(new Error("No file selected"));
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.onerror = () => reject(new Error("Could not read image"));
      img.src = ev.target.result;
    };
    reader.onerror = () => reject(new Error("Could not load file"));
    reader.readAsDataURL(file);
  });
}

// --- 8. LIGHTWEIGHT OFFLINE QR CODE SVG GENERATOR (Standard QR v1, Byte Mode, ECC-L) ---
// Produces real scannable QR codes offline for short meal pass codes like "MF-4821".
const MiniQR = (() => {
  const EXP = new Array(512);
  const LOG = new Array(256).fill(0);
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 256) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

  function rsGenPoly(nsym) {
    let g = [1];
    for (let i = 0; i < nsym; i++) {
      const next = new Array(g.length + 1).fill(0);
      const r = EXP[i];
      for (let j = 0; j < g.length; j++) {
        next[j] ^= g[j];
        next[j + 1] ^= mul(g[j], r);
      }
      g = next;
    }
    return g;
  }
  function rsEncode(data, nsym) {
    const gen = rsGenPoly(nsym);
    const res = data.concat(new Array(nsym).fill(0));
    for (let i = 0; i < data.length; i++) {
      const coef = res[i];
      if (coef !== 0) {
        for (let j = 0; j < gen.length; j++) {
          res[i + j] ^= mul(gen[j], coef);
        }
      }
    }
    return res.slice(data.length);
  }

  function makeMatrix(text) {
    // Version 1-L: 21x21, 19 data codewords, 7 ECC codewords (fits up to 17 chars)
    const str = String(text || "MF-0000").slice(0, 17);
    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
    };
    pushBits(0b0100, 4); // byte mode
    pushBits(str.length, 8);
    for (let i = 0; i < str.length; i++) pushBits(str.charCodeAt(i) & 0xff, 8);
    for (let i = 0; i < 4 && bits.length < 19 * 8; i++) bits.push(0);
    while (bits.length % 8) bits.push(0);
    const data = [];
    for (let i = 0; i < bits.length; i += 8) {
      let b = 0;
      for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
      data.push(b);
    }
    let pad = 0;
    while (data.length < 19) data.push(pad++ % 2 === 0 ? 0xec : 0x11);
    const codewords = data.concat(rsEncode(data, 7));

    const N = 21;
    const mod = Array.from({ length: N }, () => new Array(N).fill(null));
    const isFunc = Array.from({ length: N }, () => new Array(N).fill(false));
    const setF = (r, c, v) => { if (r >= 0 && r < N && c >= 0 && c < N) { mod[r][c] = v ? 1 : 0; isFunc[r][c] = true; } };

    // Finder patterns + separators
    const finder = (r0, c0) => {
      for (let r = -1; r <= 7; r++) {
        for (let c = -1; c <= 7; c++) {
          const inB = r >= 0 && r <= 6 && c >= 0 && c <= 6;
          const border = r === 0 || r === 6 || c === 0 || c === 6;
          const center = r >= 2 && r <= 4 && c >= 2 && c <= 4;
          setF(r0 + r, c0 + c, inB && (border || center));
        }
      }
    };
    finder(0, 0);
    finder(0, N - 7);
    finder(N - 7, 0);

    // Timing patterns
    for (let i = 8; i < N - 8; i++) {
      setF(6, i, i % 2 === 0);
      setF(i, 6, i % 2 === 0);
    }
    // Dark module
    setF(N - 8, 8, true);
    // Reserve format info
    for (let i = 0; i < 9; i++) {
      if (!isFunc[8][i]) isFunc[8][i] = true;
      if (!isFunc[i][8]) isFunc[i][8] = true;
    }
    for (let i = 0; i < 8; i++) {
      isFunc[8][N - 1 - i] = true;
      isFunc[N - 1 - i][8] = true;
    }

    // Place data bits with mask 0 ((r + c) % 2 === 0)
    let bitIdx = 0;
    const totalBits = codewords.length * 8;
    let upward = true;
    for (let col = N - 1; col > 0; col -= 2) {
      if (col === 6) col--;
      for (let step = 0; step < N; step++) {
        const r = upward ? N - 1 - step : step;
        for (let dc = 0; dc < 2; dc++) {
          const c = col - dc;
          if (isFunc[r][c]) continue;
          let v = 0;
          if (bitIdx < totalBits) {
            v = (codewords[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1;
            bitIdx++;
          }
          if ((r + c) % 2 === 0) v ^= 1;
          mod[r][c] = v;
        }
      }
      upward = !upward;
    }

    // Format info for ECC-L (01) + Mask 0 (000) -> 0x77c4
    const fmt = 0x77c4;
    for (let i = 0; i < 15; i++) {
      const bit = (fmt >> i) & 1;
      // Copy 1
      if (i < 6) mod[i][8] = bit;
      else if (i < 8) mod[i + 1][8] = bit;
      else mod[8][14 - i] = bit;
      // Copy 2
      if (i < 8) mod[8][N - 1 - i] = bit;
      else mod[N - 15 + i][8] = bit;
    }
    return mod;
  }

  function toSVG(text, size = 168) {
    const m = makeMatrix(text);
    const n = m.length;
    const quiet = 2;
    const total = n + quiet * 2;
    let rects = "";
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (m[r][c]) rects += `<rect x="${c + quiet}" y="${r + quiet}" width="1" height="1" fill="#0f172a"/>`;
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${size}" height="${size}" role="img" aria-label="QR Code for ${escapeHTML(text)}"><rect width="${total}" height="${total}" fill="#ffffff"/>${rects}</svg>`;
  }

  return { toSVG };
})();

// --- 8B. SERVICE MODES (Dine-In / Takeaway / Delivery) & EXTRA SABJI HELPERS ---
const SERVICE_MODES = [
  { id: "dine-in", label: "Dine-In", icon: "🪑" },
  { id: "takeaway", label: "Takeaway", icon: "🥡" },
  { id: "delivery", label: "Delivery", icon: "🛵" }
];

function getServiceModeMeta(modeId) {
  return SERVICE_MODES.find((s) => s.id === modeId) || { id: modeId, label: modeId || "Dine-In", icon: "🪑" };
}

function renderServiceModeBadges(mess) {
  const modes = Array.isArray(mess && mess.serviceModes) && mess.serviceModes.length ? mess.serviceModes : ["dine-in", "takeaway"];
  return modes.map((id) => {
    const meta = getServiceModeMeta(id);
    const label = id === "dine-in" ? t("dine_in") : id === "takeaway" ? t("takeaway") : t("delivery");
    const cls = id === "delivery" ? "badge-blue" : id === "takeaway" ? "badge-both" : "badge-muted";
    return `<span class="badge ${cls}">${meta.icon} ${escapeHTML(label)}</span>`;
  }).join("");
}

function renderExtraSabjiBadge(item) {
  if (typeof renderExtraHelpingBadge === "function") {
    return renderExtraHelpingBadge(item);
  }
  if (item && item.extraSabjiFree) {
    const note = item.extraSabjiNote ? ` (${escapeHTML(item.extraSabjiNote)})` : "";
    return `<span class="badge badge-veg">✓ ${t("extra_sabji_free")}${note}</span>`;
  }
  const paidNote = item && item.extraSabjiNote ? ` (${escapeHTML(item.extraSabjiNote)})` : "";
  return `<span class="badge badge-muted">✕ ${t("no_extra_sabji")}${paidNote}</span>`;
}

// --- 8C. STRICT PORTAL LOCK (Once logged in as a role, cannot switch!) ---
function getPortalURL(role) {
  if (role === "owner") return "owner.html";
  if (role === "ngo") return "ngo.html";
  if (role === "admin") return "admin.html";
  return "student.html";
}

function getRoleDisplayName(role) {
  if (role === "owner") return "Mess Owner";
  if (role === "ngo") return "NGO";
  if (role === "admin") return "Admin";
  return "Student";
}

function enforcePortalLock(expectedRole) {
  const u = DB.getCurrentUser();
  if (u && u.role && u.role !== expectedRole) {
    showToast(`Signed in as ${getRoleDisplayName(u.role)}. Log out to switch portal.`, "error");
    setTimeout(() => { window.location.replace(getPortalURL(u.role)); }, 150);
    return false;
  }
  return true;
}

function syncBackendBadge() {
  const el = document.getElementById("backendStatusText");
  if (!el) return;
  if (DB.backend === "netlify-database") {
    el.innerHTML = "🟢 <strong>Live Postgres DB connected</strong> · Sample messes labelled DEMO DATA. Zero passwords in browser storage.";
  } else if (DB.backend === "connecting") {
    el.textContent = "Connecting to NutriSpot cloud database...";
  } else {
    el.textContent = "Offline preview mode (local read-only sample data).";
  }
}

function syncLockedPortalUI() {
  const u = DB.getCurrentUser();
  syncBackendBadge();
  // Reset visibility first in case user logged out
  document.querySelectorAll(".desktop-links [data-portal]").forEach((el) => el.classList.remove("hidden"));
  if (!u || !u.role) return;
  // Hide desktop links that point to other roles' portals
  document.querySelectorAll(".desktop-links [data-portal]").forEach((el) => {
    if (el.getAttribute("data-portal") !== u.role) {
      el.classList.add("hidden");
    }
  });
  // Swap topbar login button to logout
  document.querySelectorAll(".topbar-auth-btn").forEach((btn) => {
    btn.textContent = t("nav_logout");
    btn.onclick = () => logoutAll();
    btn.classList.remove("btn-primary");
    btn.classList.add("btn-secondary");
  });
}

// --- 9. REUSABLE BOTTOM SHEET / MODAL (Supports ← Back button!) ---
function openSheet({ id = "mfSheet", title = "", bodyHTML = "", footerHTML = "", onBack = null }) {
  closeSheet(id);
  const ov = document.createElement("div");
  ov.id = id;
  ov.className = "sheet-overlay open";
  ov.innerHTML = `
    <div class="sheet" role="dialog" aria-modal="true">
      <div class="sheet-handle"></div>
      <div class="sheet-header">
        <div class="sheet-header-left">
          ${onBack ? `<button type="button" class="icon-btn" id="${id}_backBtn" aria-label="Go back">←</button>` : ""}
          <h3>${title}</h3>
        </div>
        <button class="icon-btn" aria-label="Close" onclick="closeSheet('${id}')">✕</button>
      </div>
      <div class="sheet-body">${bodyHTML}</div>
      ${footerHTML ? `<div class="sheet-footer">${footerHTML}</div>` : ""}
    </div>
  `;
  if (onBack) {
    ov.querySelector(`#${id}_backBtn`).addEventListener("click", onBack);
  }
  ov.addEventListener("click", (e) => { if (e.target === ov) closeSheet(id); });
  document.body.appendChild(ov);
  document.body.style.overflow = "hidden";
  return ov;
}

function closeSheet(id = "mfSheet") {
  const el = document.getElementById(id);
  if (el) el.remove();
  if (!document.querySelector(".sheet-overlay.open")) {
    document.body.style.overflow = "";
  }
}

// --- 10. SHARED AUTH SHEET (Stepped forms, NO passwords stored in LocalStorage!) ---
let _authState = { role: "student", mode: "login", step: 1 };

function openAuthSheet(role = "student", mode = "login") {
  const existing = DB.getCurrentUser();
  if (existing && existing.role) {
    openSheet({
      id: "authSheet",
      title: `Signed in as ${getRoleDisplayName(existing.role)}`,
      bodyHTML: `
        <div class="notice notice-info mb-2">
          You are already logged in as <strong>${escapeHTML(existing.name || existing.orgName || getRoleDisplayName(existing.role))}</strong> (${getRoleDisplayName(existing.role)}).
          You cannot switch to another portal while logged in.
        </div>
        <div class="stack-sm">
          <a href="${getPortalURL(existing.role)}" class="btn btn-primary btn-block">${t("my_portal")}</a>
          <button type="button" class="btn btn-danger btn-block" onclick="logoutAll()">${t("nav_logout")}</button>
        </div>
      `
    });
    return;
  }
  _authState = { role, mode, step: 1 };
  renderAuthSheet();
}

function renderAuthSheet() {
  const { role, mode, step } = _authState;
  const roleLabel = role === "owner" ? "Mess Owner" : role === "ngo" ? "NGO" : role === "admin" ? "Admin" : "Student";
  const isReg = mode === "register" && role !== "admin";
  const demoEmail = DEMO_USERS[role] ? DEMO_USERS[role].email : "aditya@demo.edu";

  const roleTabs = `
    <div class="auth-role-grid">
      ${["student", "owner", "ngo", "admin"].map((r) => `
        <button type="button" class="subtab-btn ${role === r ? "active" : ""}" onclick="_authState={role:'${r}',mode:'login',step:1};renderAuthSheet()">
          ${r === "student" ? "🎓" : r === "owner" ? "👨‍🍳" : r === "ngo" ? "🤝" : "🛡️"}<br/>${r[0].toUpperCase() + r.slice(1)}
        </button>
      `).join("")}
    </div>
  `;

  let body = roleTabs;
  body += `
    <div class="notice notice-info mb-2">
      <strong>Cloud Auth (Postgres):</strong> Real accounts use salted <code>scrypt</code> password hashing + HttpOnly session cookies. Never stored in LocalStorage.
      <button type="button" class="btn btn-sm btn-primary btn-block mt-1" onclick="quickDemoLogin('${role}')">
        ⚡ Instant Demo Sign-In as ${roleLabel}
      </button>
    </div>
  `;

  if (!isReg) {
    body += `
      <form onsubmit="handleAuthLogin(event)">
        <div class="field">
          <label>Email</label>
          <input id="authEmail" class="input" type="email" inputmode="email" value="${escapeHTML(demoEmail)}" required />
        </div>
        <div class="field">
          <label>Password</label>
          <input id="authPass" class="input" type="password" minlength="6" placeholder="Enter your password" required />
        </div>
        <button type="submit" class="btn btn-primary btn-block">Log in as ${roleLabel}</button>
      </form>
      <p class="text-sm text-muted mt-1" style="text-align:center;"><a href="javascript:void(0)" class="text-muted" onclick="openForgotPasswordSheet()">Forgot password?</a></p>
      ${role !== "admin" ? `<p class="text-sm text-muted mt-2" style="text-align:center;">New ${roleLabel}? <a href="javascript:void(0)" class="text-accent fw-700" onclick="_authState.mode='register';_authState.step=1;renderAuthSheet()">Create account</a></p>` : ""}
    `;
  } else if (role === "student") {
    body += `
      <div class="stepper">
        <div class="step-dot ${step === 1 ? "active" : "done"}"></div>
        <div class="step-dot ${step === 2 ? "active" : ""}"></div>
      </div>
      <form onsubmit="handleStudentReg(event)">
        <div class="${step === 1 ? "" : "hidden"}">
          <div class="field"><label>Full Name</label><input id="srName" class="input" placeholder="e.g. Rohan Patil" required /></div>
          <div class="field"><label>Mobile Number</label><input id="srPhone" class="input" type="tel" inputmode="tel" placeholder="+91 98XXXXXXXX" required /></div>
          <div class="field"><label>Email</label><input id="srEmail" class="input" type="email" inputmode="email" placeholder="you@college.edu" required /></div>
          <div class="btn-row">
            <button type="button" class="btn btn-secondary" onclick="_authState.mode='login';renderAuthSheet()">${t("back")}</button>
            <button type="button" class="btn btn-primary" onclick="if(srValidateStep1()) { _authState.step=2; renderAuthSheetKeepValues(['srName','srPhone','srEmail']); }">Next Step →</button>
          </div>
        </div>
        <div class="${step === 2 ? "" : "hidden"}">
          <div class="field"><label>College Name</label><input id="srCollege" class="input" placeholder="e.g. COEP / VIT / MIT" required /></div>
          <div class="field"><label>Hostel or Area</label><input id="srHostel" class="input" placeholder="e.g. Hostel Block A" required /></div>
          <div class="field"><label>Password (not stored in LocalStorage)</label><input id="srPass" class="input" type="password" minlength="6" placeholder="Min 6 characters" required /></div>
          <div class="btn-row">
            <button type="button" class="btn btn-secondary" onclick="_authState.step=1;renderAuthSheetKeepValues(['srName','srPhone','srEmail','srCollege','srHostel'])">← Back</button>
            <button type="submit" class="btn btn-primary">Register Student</button>
          </div>
        </div>
      </form>
      <p class="text-sm text-muted mt-2" style="text-align:center;">Already registered? <a href="javascript:void(0)" class="text-accent fw-700" onclick="_authState.mode='login';renderAuthSheet()">Log in</a></p>
    `;
  } else if (role === "owner") {
    body += `
      <div class="stepper">
        <div class="step-dot ${step === 1 ? "active" : "done"}"></div>
        <div class="step-dot ${step === 2 ? "active" : ""}"></div>
      </div>
      <form onsubmit="handleOwnerReg(event)">
        <div class="${step === 1 ? "" : "hidden"}">
          <div class="field"><label>Owner Name</label><input id="orName" class="input" placeholder="Full name" required /></div>
          <div class="field"><label>Mobile Number</label><input id="orPhone" class="input" type="tel" inputmode="tel" placeholder="+91 98XXXXXXXX" required /></div>
          <div class="field"><label>Email</label><input id="orEmail" class="input" type="email" inputmode="email" required /></div>
          <div class="field"><label>Password (not stored in LocalStorage)</label><input id="orPass" class="input" type="password" minlength="6" required /></div>
          <div class="btn-row">
            <button type="button" class="btn btn-secondary" onclick="_authState.mode='login';renderAuthSheet()">${t("back")}</button>
            <button type="button" class="btn btn-primary" onclick="if(orValidateStep1()) { _authState.step=2; renderAuthSheetKeepValues(['orName','orPhone','orEmail','orPass']); }">Next: Mess Details →</button>
          </div>
        </div>
        <div class="${step === 2 ? "" : "hidden"}">
          <div class="field"><label>Mess Name</label><input id="orMess" class="input" placeholder="e.g. Omkar Veg Mess" required /></div>
          <div class="field"><label>Address</label><input id="orAddr" class="input" placeholder="Street & landmark" required /></div>
          <div class="field"><label>Area / Near College</label><input id="orLoc" class="input" placeholder="e.g. Shivajinagar" required /></div>
          <div class="field"><label>Service Portals Offered</label>
            <div class="chip-row">
              <label class="chip-btn" style="font-size:0.85rem;"><input type="checkbox" class="orMode" value="dine-in" checked /> 🪑 Dine-In</label>
              <label class="chip-btn" style="font-size:0.85rem;"><input type="checkbox" class="orMode" value="takeaway" checked /> 🥡 Takeaway</label>
              <label class="chip-btn" style="font-size:0.85rem;"><input type="checkbox" class="orMode" value="delivery" /> 🛵 Delivery</label>
            </div>
          </div>
          <div class="field"><label>Short Description</label><textarea id="orDesc" class="textarea" placeholder="What kind of food do you serve?"></textarea></div>
          <div class="field"><label>FSSAI Licence No. (optional)</label><input id="orFssai" class="input" inputmode="numeric" placeholder="Shown as owner-provided until checked by Admin" /></div>
          <div class="btn-row">
            <button type="button" class="btn btn-secondary" onclick="_authState.step=1;renderAuthSheetKeepValues(['orName','orPhone','orEmail','orMess','orAddr','orLoc','orDesc','orFssai'])">← Back</button>
            <button type="submit" class="btn btn-amber">Register Mess</button>
          </div>
        </div>
      </form>
      <p class="text-sm text-muted mt-2" style="text-align:center;">Already registered? <a href="javascript:void(0)" class="text-accent fw-700" onclick="_authState.mode='login';renderAuthSheet()">Log in</a></p>
    `;
  } else if (role === "ngo") {
    body += `
      <div class="notice notice-warn mb-2">New NGOs start as <strong>Pending</strong> until the Admin approves them. Only approved NGOs can see and claim surplus food.</div>
      <form onsubmit="handleNGOReg(event)">
        <div class="field"><label>Organisation Name</label><input id="nrOrg" class="input" required /></div>
        <div class="field"><label>Registration Number</label><input id="nrReg" class="input" placeholder="e.g. MH/PUN/2026/NGO-001" required /></div>
        <div class="form-2col">
          <div class="field"><label>Contact Person</label><input id="nrPerson" class="input" required /></div>
          <div class="field"><label>Phone</label><input id="nrPhone" class="input" type="tel" inputmode="tel" required /></div>
        </div>
        <div class="field"><label>Email</label><input id="nrEmail" class="input" type="email" inputmode="email" required /></div>
        <div class="field"><label>Address</label><input id="nrAddr" class="input" required /></div>
        <div class="field"><label>Service Area</label><input id="nrArea" class="input" placeholder="e.g. Kothrud, Shivajinagar" required /></div>
        <div class="field"><label>Password (not stored in LocalStorage)</label><input id="nrPass" class="input" type="password" minlength="6" required /></div>
        <div class="btn-row">
          <button type="button" class="btn btn-secondary" onclick="_authState.mode='login';renderAuthSheet()">${t("back")}</button>
          <button type="submit" class="btn btn-success">Submit NGO Registration</button>
        </div>
      </form>
      <p class="text-sm text-muted mt-2" style="text-align:center;">Already registered? <a href="javascript:void(0)" class="text-accent fw-700" onclick="_authState.mode='login';renderAuthSheet()">Log in</a></p>
    `;
  }

  openSheet({ id: "authSheet", title: `${isReg ? "Register" : "Log in"} · ${roleLabel}`, bodyHTML: body });
}

function renderAuthSheetKeepValues(ids) {
  const vals = {};
  ids.forEach((id) => { const el = document.getElementById(id); if (el) vals[id] = el.value; });
  renderAuthSheet();
  ids.forEach((id) => { const el = document.getElementById(id); if (el && vals[id] !== undefined) el.value = vals[id]; });
}
function srValidateStep1() {
  const n = document.getElementById("srName").value.trim();
  const p = document.getElementById("srPhone").value.trim();
  const e = document.getElementById("srEmail").value.trim();
  if (!n || !p || !e.includes("@")) { showToast("Please fill name, phone and valid email.", "error"); return false; }
  return true;
}
function orValidateStep1() {
  const n = document.getElementById("orName").value.trim();
  const p = document.getElementById("orPhone").value.trim();
  const e = document.getElementById("orEmail").value.trim();
  const pw = document.getElementById("orPass").value;
  if (!n || !p || !e.includes("@") || pw.length < 6) { showToast("Fill all fields (password min 6 chars).", "error"); return false; }
  return true;
}

async function quickDemoLogin(role) {
  try {
    await DB.demoLogin(role);
    closeSheet("authSheet");
    showToast(`Signed in as demo ${role}!`, "success");
    const target = getPortalURL(role);
    setTimeout(() => { window.location.href = target; }, 250);
  } catch (err) {
    showToast(err.message || "Demo sign-in failed.", "error");
  }
}

async function handleAuthLogin(e) {
  e.preventDefault();
  const email = document.getElementById("authEmail").value.trim();
  const password = document.getElementById("authPass").value;
  const role = _authState.role;
  try {
    await DB.login(email, password, role);
    closeSheet("authSheet");
    showToast("Logged in!", "success");
    const target = getPortalURL(role);
    setTimeout(() => { window.location.href = target; }, 250);
  } catch (err) {
    showToast(err.message, "error");
  }
}

async function handleStudentReg(e) {
  e.preventDefault();
  try {
    await DB.register({
      role: "student",
      name: document.getElementById("srName").value.trim(),
      phone: document.getElementById("srPhone").value.trim(),
      email: document.getElementById("srEmail").value.trim(),
      college: document.getElementById("srCollege").value.trim(),
      hostel: document.getElementById("srHostel").value.trim(),
      password: document.getElementById("srPass").value
    });
    closeSheet("authSheet");
    showToast("Student account created & saved in Postgres!", "success");
    setTimeout(() => { window.location.href = "student.html"; }, 250);
  } catch (err) {
    showToast(err.message, "error");
  }
}

async function handleOwnerReg(e) {
  e.preventDefault();
  try {
    const modes = Array.from(document.querySelectorAll(".orMode:checked")).map((c) => c.value);
    const serviceModes = modes.length ? modes : ["dine-in"];
    await DB.register({
      role: "owner",
      name: document.getElementById("orName").value.trim(),
      phone: document.getElementById("orPhone").value.trim(),
      email: document.getElementById("orEmail").value.trim(),
      password: document.getElementById("orPass").value,
      messName: document.getElementById("orMess").value.trim(),
      address: document.getElementById("orAddr").value.trim(),
      location: document.getElementById("orLoc").value.trim(),
      description: document.getElementById("orDesc").value.trim(),
      fssaiNumber: document.getElementById("orFssai").value.trim(),
      serviceModes
    });
    closeSheet("authSheet");
    showToast("Mess registered in Postgres! Now add your menu.", "success");
    setTimeout(() => { window.location.href = "owner.html"; }, 250);
  } catch (err) {
    showToast(err.message, "error");
  }
}

async function handleNGOReg(e) {
  e.preventDefault();
  try {
    await DB.register({
      role: "ngo",
      orgName: document.getElementById("nrOrg").value.trim(),
      regNumber: document.getElementById("nrReg").value.trim(),
      name: document.getElementById("nrPerson").value.trim(),
      phone: document.getElementById("nrPhone").value.trim(),
      email: document.getElementById("nrEmail").value.trim(),
      address: document.getElementById("nrAddr").value.trim(),
      serviceArea: document.getElementById("nrArea").value.trim(),
      password: document.getElementById("nrPass").value
    });
    closeSheet("authSheet");
    showToast("NGO registered! Waiting for Admin approval.", "success");
    setTimeout(() => { window.location.href = "ngo.html"; }, 250);
  } catch (err) {
    showToast(err.message, "error");
  }
}

async function logoutAll() {
  await DB.logout();
  showToast("Logged out.", "info");
  setTimeout(() => { window.location.href = "index.html"; }, 200);
}

function resetDemoWithConfirm() {
  DB.sync().then(() => showToast("Synced latest data from live Postgres database!", "success"));
}

// --- Forgot Password / Email Verify / Browser Push Helpers ---
function openForgotPasswordSheet() {
  closeSheet("authSheet");
  openSheet({
    id: "resetReqSheet",
    title: "Reset Password",
    onBack: () => { closeSheet("resetReqSheet"); openAuthSheet("student", "login"); },
    bodyHTML: `
      <form onsubmit="handleForgotPassword(event)">
        <p class="text-sm text-muted mb-2">Enter your registered email to request a single-use password reset link (valid 30 min).</p>
        <div class="field"><label>Email</label><input id="fpEmail" class="input" type="email" inputmode="email" required placeholder="you@college.edu" /></div>
        <button type="submit" class="btn btn-primary btn-block">Send Reset Link</button>
        <div id="fpResult" class="mt-2"></div>
      </form>
    `
  });
}

async function handleForgotPassword(e) {
  e.preventDefault();
  const out = document.getElementById("fpResult");
  try {
    const res = await DB.requestPasswordReset(document.getElementById("fpEmail").value.trim());
    out.innerHTML = `<div class="notice ${res.sent ? "notice-ok" : "notice-warn"} text-sm">${escapeHTML(res.message)}</div>`;
  } catch (err) {
    out.innerHTML = `<div class="notice notice-err text-sm">${escapeHTML(err.message)}</div>`;
  }
}

function openResetPasswordForm(token) {
  openSheet({
    id: "resetFormSheet",
    title: "Set New Password",
    bodyHTML: `
      <form onsubmit="handleResetPasswordSubmit(event,'${escapeHTML(token)}')">
        <div class="field"><label>New Password (min 6 characters)</label><input id="rpNewPass" class="input" type="password" minlength="6" required /></div>
        <button type="submit" class="btn btn-primary btn-block">Update Password</button>
      </form>
    `
  });
}

async function handleResetPasswordSubmit(e, token) {
  e.preventDefault();
  try {
    const res = await DB.resetPassword(token, document.getElementById("rpNewPass").value);
    closeSheet("resetFormSheet");
    showToast(res.message || "Password updated!", "success");
    openAuthSheet("student", "login");
  } catch (err) {
    showToast(err.message, "error");
  }
}

function _urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = atob(base64);
  return Uint8Array.from([...rawData].map((ch) => ch.charCodeAt(0)));
}

async function enableBrowserNotifications() {
  if (!("Notification" in window)) {
    showToast("Browser notifications are not supported on this device.", "info");
    return;
  }
  const perm = await Notification.requestPermission();
  if (perm !== "granted") {
    showToast("Notification permission denied.", "info");
    return;
  }
  try {
    const pk = await DB.getPushPublicKey();
    if (pk.configured && pk.publicKey && "serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: _urlBase64ToUint8Array(pk.publicKey)
      });
      if (DB.getCurrentUser()) await DB.subscribePush(sub.toJSON());
      showToast("Background Web Push enabled!", "success");
      return;
    }
    new Notification("NutriSpot Alerts Enabled", {
      body: "In-app & foreground alerts are active. Background push activates once VAPID keys are set in Netlify.",
      icon: "icon-192.png"
    });
    showToast("Browser alerts enabled (add VAPID keys for background push).", "info");
  } catch (err) {
    showToast(err.message || "Could not enable push alerts.", "error");
  }
}

document.addEventListener("DOMContentLoaded", async () => {
  const params = new URLSearchParams(window.location.search);
  const vt = params.get("verify_token");
  const rt = params.get("reset_token");
  if (vt || rt) {
    history.replaceState({}, "", window.location.pathname);
    if (vt) {
      try {
        const res = await DB.verifyEmailToken(vt);
        showToast(res.message || "Email verified!", "success");
      } catch (err) {
        showToast(err.message, "error");
      }
    } else if (rt) {
      openResetPasswordForm(rt);
    }
  }
});

// --- 11. PWA ADD-TO-HOME-SCREEN & SERVICE WORKER ---
let deferredInstallPrompt = null;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  document.querySelectorAll(".install-app-btn").forEach((b) => b.classList.remove("hidden"));
});

async function promptInstallApp() {
  if (deferredInstallPrompt) {
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
  } else {
    showToast("Open browser menu (⋮ or Share) and tap 'Add to Home screen'.", "info");
  }
}

document.addEventListener("DOMContentLoaded", () => {
  updateThemeButtonIcons();
  if (typeof applyTranslations === "function") applyTranslations();
  syncLockedPortalUI();
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }
});
window.addEventListener("nutrispot:synced", syncLockedPortalUI);
