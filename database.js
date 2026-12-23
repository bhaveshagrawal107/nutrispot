// ==========================================================================
// NUTRISPOT - CLOUD POSTGRES ADAPTER (Netlify Database + Real Session Auth)
//
// Connected to:
//   GET  /api/bootstrap         (public catalog + role-scoped private data)
//   POST /api/auth/*            (salted scrypt auth + HttpOnly cookie session)
//   *    /api/db/*              (authenticated, role-checked Postgres writes)
//
// Security:
// - ZERO passwords are ever stored in LocalStorage or SessionStorage!
// - On Netlify (same-origin): uses HttpOnly; SameSite=Lax; Secure cookies only.
// - On GitHub Pages (bhaveshagrawal107.github.io): routes /api/* to the live
//   Netlify Postgres backend using an opaque SHA-256-hashed Bearer session token
//   stored in sessionStorage (cleared on logout or tab close).
// - In-memory cache holds the latest server snapshot so UI renders smoothly.
// - Falls back to read-only sample seed ONLY if opened directly via file://.
// ==========================================================================

const NUTRISPOT_API_BASE = (typeof location !== "undefined" && location.hostname === "bhaveshagrawal107.github.io")
  ? "https://nutrispot-app.netlify.app"
  : "";
const NUTRISPOT_BEARER_KEY = "ns_session_bearer";
if (typeof window !== "undefined") window.NUTRISPOT_API_BASE = NUTRISPOT_API_BASE;

const DB = {
  backend: "connecting", // "netlify-database" | "offline" | "connecting"
  syncError: "",
  _synced: false,
  _state: {
    user: null,
    messes: typeof INITIAL_MESSES !== "undefined" ? INITIAL_MESSES : [],
    ngos: typeof INITIAL_NGOS !== "undefined" ? INITIAL_NGOS : [],
    surplus: [],
    bookings: [],
    attendance: [],
    wasteLogs: [],
    pauses: [],
    polls: typeof INITIAL_POLLS !== "undefined" ? INITIAL_POLLS : [],
    expenses: [],
    budgetTarget: 3500,
    favorites: [],
    recent: [],
    notifications: typeof INITIAL_NOTIFICATIONS !== "undefined" ? INITIAL_NOTIFICATIONS : [],
    intake: [],
    impactStats: { kg: 0, servings: 0, count: 0 },
    capabilities: { mediaStorage: "netlify-blobs", emailConfigured: false, paymentConfigured: false, pushConfigured: false }
  },

  ready: null,

  init() {
    if (location.protocol.startsWith("http")) {
      this.ready = this.sync();
    } else {
      // Offline file:// preview fallback (read-only sample data)
      this.backend = "offline";
      this._synced = true;
      this.ready = Promise.resolve(this._state);
    }
  },

  isCloudEnabled() {
    return this.backend === "netlify-database";
  },

  isCrossOrigin() {
    return Boolean(NUTRISPOT_API_BASE);
  },

  _getBearer() {
    if (!this.isCrossOrigin()) return "";
    try { return sessionStorage.getItem(NUTRISPOT_BEARER_KEY) || ""; } catch (e) { return ""; }
  },

  _setBearer(token) {
    if (!this.isCrossOrigin()) return;
    try {
      if (token) sessionStorage.setItem(NUTRISPOT_BEARER_KEY, token);
      else sessionStorage.removeItem(NUTRISPOT_BEARER_KEY);
    } catch (e) {}
  },

  resolveMediaUrl(url) {
    if (typeof url === "string" && url.startsWith("/api/media/") && this.isCrossOrigin()) {
      return NUTRISPOT_API_BASE + url;
    }
    return url;
  },

  _normalizeMediaUrls(obj) {
    if (!this.isCrossOrigin() || !obj) return obj;
    if (Array.isArray(obj)) return obj.map((v) => this._normalizeMediaUrls(v));
    if (typeof obj === "string") return this.resolveMediaUrl(obj);
    if (typeof obj === "object") {
      for (const k of Object.keys(obj)) {
        if (typeof obj[k] === "string" && obj[k].startsWith("/api/media/")) {
          obj[k] = this.resolveMediaUrl(obj[k]);
        } else if (obj[k] && typeof obj[k] === "object") {
          this._normalizeMediaUrls(obj[k]);
        }
      }
    }
    return obj;
  },

  async _api(path, { method = "GET", body = undefined } = {}) {
    const cross = this.isCrossOrigin();
    const url = (cross && path.startsWith("/api/")) ? (NUTRISPOT_API_BASE + path) : path;
    const opts = {
      method,
      credentials: cross ? "omit" : "same-origin",
      headers: {}
    };
    if (cross) {
      opts.headers["X-Auth-Transport"] = "bearer";
      const tok = this._getBearer();
      if (tok) opts.headers["Authorization"] = `Bearer ${tok}`;
    }
    if (body !== undefined) {
      opts.headers["Content-Type"] = "application/json";
      opts.body = JSON.stringify(body);
    }
    const res = await fetch(url, opts);
    let data = null;
    try { data = await res.json(); } catch (e) {}
    if (!res.ok) {
      const err = new Error((data && data.error) || `Request failed (HTTP ${res.status}).`);
      err.status = res.status;
      throw err;
    }
    return data;
  },

  async sync() {
    try {
      const snap = await this._api("/api/bootstrap");
      if (this.isCrossOrigin() && !snap.user) this._setBearer("");
      const messes = Array.isArray(snap.messes) ? this._normalizeMediaUrls(snap.messes) : [];
      const surplus = Array.isArray(snap.surplus) ? this._normalizeMediaUrls(snap.surplus) : [];
      this._state = {
        user: snap.user || null,
        messes,
        ngos: Array.isArray(snap.ngos) ? snap.ngos : [],
        surplus,
        bookings: Array.isArray(snap.bookings) ? snap.bookings : [],
        attendance: Array.isArray(snap.attendance) ? snap.attendance : [],
        wasteLogs: Array.isArray(snap.wasteLogs) ? snap.wasteLogs : [],
        pauses: Array.isArray(snap.pauses) ? snap.pauses : [],
        polls: Array.isArray(snap.polls) ? snap.polls : [],
        expenses: Array.isArray(snap.expenses) ? snap.expenses : [],
        budgetTarget: Number(snap.budgetTarget ?? 3500),
        favorites: Array.isArray(snap.favorites) ? snap.favorites : [],
        recent: Array.isArray(snap.recent) ? snap.recent : [],
        notifications: Array.isArray(snap.notifications) ? snap.notifications : [],
        intake: Array.isArray(snap.intake) ? snap.intake : [],
        impactStats: snap.impactStats || { kg: 0, servings: 0, count: 0 },
        capabilities: snap.capabilities || { mediaStorage: "netlify-blobs", emailConfigured: false, paymentConfigured: false, pushConfigured: false }
      };
      this.backend = snap.backend || "netlify-database";
      this.syncError = "";
      this._synced = true;
      window.dispatchEvent(new CustomEvent("nutrispot:synced", { detail: { user: this._state.user } }));
      return this._state;
    } catch (err) {
      this.syncError = err.message || "Could not connect to database.";
      this.backend = "offline";
      this._synced = true;
      console.error("NutriSpot DB sync error:", err);
      window.dispatchEvent(new CustomEvent("nutrispot:synced", { detail: { error: this.syncError } }));
      return this._state;
    }
  },

  _bgWrite(promise, label = "Save failed") {
    promise.catch((err) => {
      if (typeof showToast === "function") showToast(`${label}: ${err.message}`, "error");
      if (err.status === 401 && typeof openAuthSheet === "function") {
        openAuthSheet("student", "login");
      }
      this.sync();
    });
    return promise;
  },

  // --- AUTH (Real server-side scrypt + HttpOnly Postgres session cookie!) ---
  getCurrentUser() { return this._state.user; },

  async login(email, password, role) {
    const res = await this._api("/api/auth/login", { method: "POST", body: { email, password, role } });
    if (res && res.sessionToken) this._setBearer(res.sessionToken);
    await this.sync();
    return res.user;
  },

  async demoLogin(role) {
    const res = await this._api("/api/auth/demo", { method: "POST", body: { role } });
    if (res && res.sessionToken) this._setBearer(res.sessionToken);
    await this.sync();
    return res.user;
  },

  async register(payload) {
    const res = await this._api("/api/auth/register", { method: "POST", body: payload });
    if (res && res.sessionToken) this._setBearer(res.sessionToken);
    await this.sync();
    return res.user;
  },

  async logout() {
    try { await this._api("/api/auth/logout", { method: "POST" }); } catch (e) {}
    this._setBearer("");
    this._state.user = null;
    await this.sync();
  },

  // Compatibility helpers (no passwords stored anywhere!)
  setCurrentUser() {},
  getProfiles() { return this._state.user ? [this._state.user] : []; },
  resetDemoData() {
    if (typeof showToast === "function") {
      showToast("Live Postgres database is active. Reloading latest server data.", "info");
    }
    this.sync();
  },

  // --- MESSES ---
  getMesses() { return this._state.messes || []; },
  getMessById(id) { return this.getMesses().find((m) => m.id === id) || null; },
  saveMess(mess) {
    const idx = this._state.messes.findIndex((m) => m.id === mess.id);
    if (idx >= 0) this._state.messes[idx] = { ...this._state.messes[idx], ...mess };
    this._bgWrite(
      this._api("/api/db/messes", { method: "POST", body: mess }).then((res) => {
        if (res && res.mess) {
          const i = this._state.messes.findIndex((m) => m.id === res.mess.id);
          if (i >= 0) this._state.messes[i] = res.mess;
        }
      }),
      "Could not save mess"
    );
    return mess;
  },
  deleteMess(id) {
    this._state.messes = this._state.messes.filter((m) => m.id !== id);
    this._bgWrite(this._api(`/api/db/messes/${encodeURIComponent(id)}`, { method: "DELETE" }), "Could not delete mess");
  },
  incrementMessVisit(id) {
    const m = this.getMessById(id);
    if (m) m.profileVisits = (m.profileVisits || 0) + 1;
    if (this.isCloudEnabled()) {
      this._api(`/api/db/messes/${encodeURIComponent(id)}/visit`, { method: "POST" }).catch(() => {});
    }
  },

  // --- NOTIFICATIONS ---
  getNotifications() { return this._state.notifications || []; },
  addNotification(messId, title, body) {
    const rec = { id: "n-" + Date.now().toString(36), messId, title, body, time: new Date().toISOString(), read: false };
    this._state.notifications.unshift(rec);
    if (this._state.user && (this._state.user.role === "owner" || this._state.user.role === "admin")) {
      this._api("/api/db/notifications", { method: "POST", body: { messId, title, body } }).catch(() => {});
    }
  },
  markAllNotificationsRead() {
    this._state.notifications = this._state.notifications.map((n) => ({ ...n, read: true }));
    if (this._state.user) {
      this._api("/api/db/notifications/read", { method: "POST" }).catch(() => {});
    }
  },

  // --- NGOs & ADMIN ---
  getNGOs() { return this._state.ngos || []; },
  getNGOById(id) { return this.getNGOs().find((n) => n.id === id) || null; },
  setNGOStatus(id, status) {
    const ngo = this.getNGOById(id);
    if (ngo) ngo.status = status;
    this._bgWrite(
      this._api(`/api/db/ngos/${encodeURIComponent(id)}/status`, { method: "POST", body: { status } }),
      "Could not update NGO status"
    );
    return ngo;
  },

  // --- SURPLUS FOOD ---
  getSurplusListings() { return this._state.surplus || []; },
  addSurplus(listing) {
    return this._api("/api/db/surplus", { method: "POST", body: listing }).then((res) => {
      if (res && res.listing) this._state.surplus.unshift(res.listing);
      return res.listing;
    });
  },
  async claimSurplus(surplusId) {
    const res = await this._api(`/api/db/surplus/${encodeURIComponent(surplusId)}/claim`, { method: "POST" });
    await this.sync();
    return res.listing;
  },
  async markSurplusCollected(surplusId, _ngoId, conditionNote) {
    const res = await this._api(`/api/db/surplus/${encodeURIComponent(surplusId)}/collect`, {
      method: "POST",
      body: { conditionNote }
    });
    await this.sync();
    return res.listing;
  },
  getImpactStats(messId = null) {
    if (!messId) return this._state.impactStats || { kg: 0, servings: 0, count: 0 };
    const list = this.getSurplusListings().filter((s) => s.status === "collected" && s.messId === messId);
    const kg = list.reduce((sum, s) => sum + (s.unit === "kg" ? Number(s.quantity || 0) : Number(s.quantity || 0) * 0.35), 0);
    const servings = list.reduce((sum, s) => sum + Number(s.servingsEstimate || s.quantity || 0), 0);
    return { kg: Math.round(kg * 10) / 10, servings: Math.round(servings), count: list.length };
  },

  // --- BOOKINGS & SINGLE-USE QR PASS ---
  getBookings() { return this._state.bookings || []; },
  async createBooking(booking) {
    const res = await this._api("/api/db/bookings", { method: "POST", body: booking });
    if (res && res.booking) this._state.bookings.unshift(res.booking);
    return res.booking;
  },
  async updateBookingStatus(id, status) {
    const res = await this._api(`/api/db/bookings/${encodeURIComponent(id)}/status`, { method: "POST", body: { status } });
    if (res && res.booking) {
      const i = this._state.bookings.findIndex((b) => b.id === id);
      if (i >= 0) this._state.bookings[i] = res.booking;
    }
    return res.booking;
  },
  async redeemPassCode(passCode, messId) {
    const res = await this._api("/api/db/bookings/redeem", { method: "POST", body: { passCode, messId } });
    await this.sync();
    return res.booking;
  },
  canStudentReviewMess(studentId, messId) {
    if (!studentId) return false;
    return this.getBookings().some(
      (b) => b.studentId === studentId && b.messId === messId && (b.status === "completed" || b.qrUsed === true)
    );
  },

  // --- REVIEWS ---
  async addReview(messId, review) {
    const res = await this._api(`/api/db/messes/${encodeURIComponent(messId)}/reviews`, { method: "POST", body: review });
    if (res && res.mess) {
      const i = this._state.messes.findIndex((m) => m.id === messId);
      if (i >= 0) this._state.messes[i] = res.mess;
    }
    return res.mess;
  },
  replyToReview(messId, reviewId, replyText) {
    const m = this.getMessById(messId);
    const rev = m && m.reviews ? m.reviews.find((r) => r.id === reviewId) : null;
    if (rev) rev.ownerReply = replyText;
    this._bgWrite(
      this._api(`/api/db/messes/${encodeURIComponent(messId)}/reviews/${encodeURIComponent(reviewId)}/reply`, {
        method: "POST",
        body: { replyText }
      }),
      "Could not post reply"
    );
    return rev;
  },

  // --- ATTENDANCE ("Am I Eating Today?") ---
  getAttendance() { return this._state.attendance || []; },
  setAttendance(messId, student, date, meal, choice) {
    const idx = this._state.attendance.findIndex((a) => a.messId === messId && a.studentId === student.id && a.date === date && a.meal === meal);
    const rec = { id: idx >= 0 ? this._state.attendance[idx].id : "tmp-" + Date.now(), messId, studentId: student.id, studentName: student.name, date, meal, choice, updatedAt: new Date().toISOString() };
    if (idx >= 0) this._state.attendance[idx] = rec;
    else this._state.attendance.unshift(rec);
    this._bgWrite(
      this._api("/api/db/attendance", { method: "POST", body: { messId, date, meal, choice } }),
      "Could not save attendance"
    );
    return rec;
  },

  // --- WASTE LOGS ---
  getWasteLogs(messId = null) {
    const list = this._state.wasteLogs || [];
    return messId ? list.filter((w) => w.messId === messId) : list;
  },
  addWasteLog(entry) {
    const rec = { id: "tmp-" + Date.now(), ...entry };
    this._state.wasteLogs.unshift(rec);
    this._bgWrite(this._api("/api/db/waste", { method: "POST", body: entry }).then((r) => {
      if (r && r.log) {
        const i = this._state.wasteLogs.indexOf(rec);
        if (i >= 0) this._state.wasteLogs[i] = r.log;
      }
    }), "Could not save waste log");
    return rec;
  },

  // --- MEAL PAUSE ---
  getPauses(filter = {}) {
    return (this._state.pauses || []).filter((p) => {
      if (filter.messId && p.messId !== filter.messId) return false;
      if (filter.studentId && p.studentId !== filter.studentId) return false;
      return true;
    });
  },
  addPause(pause) {
    const rec = { id: "tmp-" + Date.now(), status: "pending", createdAt: new Date().toISOString(), ...pause };
    this._state.pauses.unshift(rec);
    this._bgWrite(this._api("/api/db/pauses", { method: "POST", body: pause }).then((r) => {
      if (r && r.pause) {
        const i = this._state.pauses.indexOf(rec);
        if (i >= 0) this._state.pauses[i] = r.pause;
      }
    }), "Could not submit pause request");
    return rec;
  },
  setPauseStatus(id, status) {
    const p = this._state.pauses.find((x) => x.id === id);
    if (p) p.status = status;
    this._bgWrite(this._api(`/api/db/pauses/${encodeURIComponent(id)}/status`, { method: "POST", body: { status } }), "Could not update pause");
    return p;
  },

  // --- MENU POLLS ---
  getPolls(messId = null) {
    const list = this._state.polls || [];
    return messId ? list.filter((p) => p.messId === messId) : list;
  },
  createPoll(poll) {
    const rec = { id: "tmp-" + Date.now(), voters: [], createdAt: new Date().toISOString().slice(0, 10), ...poll };
    this._state.polls.unshift(rec);
    this._bgWrite(this._api("/api/db/polls", { method: "POST", body: poll }).then((r) => {
      if (r && r.poll) {
        const i = this._state.polls.indexOf(rec);
        if (i >= 0) this._state.polls[i] = r.poll;
      }
    }), "Could not publish poll");
    return rec;
  },
  async votePoll(pollId, optionId) {
    const res = await this._api(`/api/db/polls/${encodeURIComponent(pollId)}/vote`, { method: "POST", body: { optionId } });
    if (res && res.poll) {
      const i = this._state.polls.findIndex((p) => p.id === pollId);
      if (i >= 0) this._state.polls[i] = res.poll;
    }
    return res.poll;
  },

  // --- BUDGET TRACKER (Private to signed-in student) ---
  getBudget() {
    const target = Number(this._state.budgetTarget || 3500);
    const expenses = this._state.expenses || [];
    const spent = expenses.reduce((s, e) => s + Number(e.amount || 0), 0);
    const weekAgo = Date.now() - 7 * 86400000;
    const weeklySpent = expenses.filter((e) => new Date(e.date).getTime() >= weekAgo).reduce((s, e) => s + Number(e.amount || 0), 0);
    return { target, spent, weeklySpent, remaining: Math.max(0, target - spent), pct: Math.min(100, Math.round((spent / target) * 100)), expenses };
  },
  setBudgetTarget(amount) {
    this._state.budgetTarget = Number(amount) || 3500;
    this._bgWrite(this._api("/api/db/budget", { method: "POST", body: { target: this._state.budgetTarget } }), "Could not update budget");
  },
  addExpense(exp) {
    const rec = { id: "tmp-" + Date.now(), ...exp };
    this._state.expenses.unshift(rec);
    this._bgWrite(this._api("/api/db/expenses", { method: "POST", body: exp }).then((r) => {
      if (r && r.expense) {
        const i = this._state.expenses.indexOf(rec);
        if (i >= 0) this._state.expenses[i] = r.expense;
      }
    }), "Could not save expense");
  },
  deleteExpense(id) {
    this._state.expenses = this._state.expenses.filter((e) => e.id !== id);
    this._bgWrite(this._api(`/api/db/expenses/${encodeURIComponent(id)}`, { method: "DELETE" }), "Could not delete expense");
  },

  // --- FAVORITES & RECENT ---
  getFavorites() { return this._state.favorites || []; },
  isFavorite(id) { return this.getFavorites().includes(id); },
  toggleFavorite(id) {
    if (!this._state.user) {
      if (typeof showToast === "function") showToast("Log in to save favorites to your account.", "info");
      if (typeof openAuthSheet === "function") openAuthSheet("student", "login");
      return false;
    }
    const exists = this._state.favorites.includes(id);
    this._state.favorites = exists ? this._state.favorites.filter((x) => x !== id) : [...this._state.favorites, id];
    this._bgWrite(this._api("/api/db/favorites/toggle", { method: "POST", body: { messId: id } }), "Could not save favorite");
    return !exists;
  },
  getRecent() { return this._state.recent || []; },
  addRecent(id) {
    if (!this._state.user) return;
    this._state.recent = [id, ...this._state.recent.filter((x) => x !== id)].slice(0, 6);
    this._api("/api/db/recent", { method: "POST", body: { messId: id } }).catch(() => {});
  },

  // --- PRIVATE STUDENT NUTRITION INTAKE LOGS (Strictly scoped to signed-in student!) ---
  getMyIntake(studentId) {
    if (!this._state.user || !studentId || this._state.user.id !== studentId) return [];
    return this._state.intake || [];
  },
  async addIntake(entry) {
    const res = await this._api("/api/db/intake", { method: "POST", body: entry });
    if (res && res.record) this._state.intake.unshift(res.record);
    return res.record;
  },
  async updateIntake(id, _studentId, patch) {
    const res = await this._api(`/api/db/intake/${encodeURIComponent(id)}`, { method: "PUT", body: patch });
    if (res && res.record) {
      const i = this._state.intake.findIndex((r) => r.id === id);
      if (i >= 0) this._state.intake[i] = res.record;
    }
    return res.record;
  },
  async deleteIntake(id) {
    await this._api(`/api/db/intake/${encodeURIComponent(id)}`, { method: "DELETE" });
    this._state.intake = this._state.intake.filter((r) => r.id !== id);
    return true;
  },

  // --- CAPABILITIES, MEDIA BLOBS, EMAIL AUTH, PAYMENTS & WEB PUSH ---
  getCapabilities() {
    return this._state.capabilities || { mediaStorage: "netlify-blobs", emailConfigured: false, paymentConfigured: false, pushConfigured: false };
  },
  async uploadPhoto(dataUrl, folder = "meals") {
    const res = await this._api("/api/media/upload", { method: "POST", body: { dataUrl, folder } });
    return this.resolveMediaUrl(res.url); // e.g. /api/media/meals/img-xxxx.jpg
  },
  async requestEmailVerify() {
    return this._api("/api/auth/request-verify", { method: "POST" });
  },
  async verifyEmailToken(token) {
    const res = await this._api("/api/auth/verify-email", { method: "POST", body: { token } });
    await this.sync();
    return res;
  },
  async requestPasswordReset(email) {
    return this._api("/api/auth/request-reset", { method: "POST", body: { email } });
  },
  async resetPassword(token, newPassword) {
    return this._api("/api/auth/reset-password", { method: "POST", body: { token, newPassword } });
  },
  async createPaymentOrder(payload) {
    return this._api("/api/payments/create-order", { method: "POST", body: payload });
  },
  async verifyPayment(payload) {
    const res = await this._api("/api/payments/verify", { method: "POST", body: payload });
    await this.sync();
    return res;
  },
  async getPushPublicKey() {
    return this._api("/api/push/public-key");
  },
  async subscribePush(sub) {
    return this._api("/api/push/subscribe", { method: "POST", body: sub });
  },
  async unsubscribePush(endpoint = "") {
    return this._api("/api/push/subscribe", { method: "DELETE", body: { endpoint } });
  },
  async testPush() {
    return this._api("/api/push/test", { method: "POST" });
  }
};

DB.init();
