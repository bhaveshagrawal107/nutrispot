// ==========================================================================
// MESSFINDER - NGO PORTAL (Mobile-first)
// Only Admin-approved NGOs can see and claim surplus food listings.
// One NGO per listing; NGO confirms food condition at pickup.
// ==========================================================================

let ngoTab = "available";
let activeNgoId = "ngo-01";

document.addEventListener("DOMContentLoaded", () => {
  if (!enforcePortalLock("ngo")) return;
  const u = DB.getCurrentUser();
  if (u && u.role === "ngo" && u.ngoId) activeNgoId = u.ngoId;
  renderNGO();
});
window.addEventListener("messfinder:langchange", renderNGO);
window.addEventListener("nutrispot:synced", () => {
  if (!enforcePortalLock("ngo")) return;
  const u = DB.getCurrentUser();
  if (u && u.role === "ngo" && u.ngoId) activeNgoId = u.ngoId;
  syncLockedPortalUI();
  renderNGO();
});

function renderNGO() {
  document.querySelectorAll(".bnav-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === ngoTab));
  const ngos = DB.getNGOs();
  const ngo = DB.getNGOById(activeNgoId) || ngos[0];
  const el = document.getElementById("ngoContent");
  if (!ngo) {
    el.innerHTML = `<div class="empty-state"><h3>No NGO registered</h3><button class="btn btn-primary mt-2" onclick="openAuthSheet('ngo','register')">Register as NGO</button></div>`;
    return;
  }
  const switcher = ngos.map((n) => `<option value="${n.id}" ${n.id === ngo.id ? "selected" : ""}>${escapeHTML(n.orgName)} (${n.status})</option>`).join("");
  const approved = ngo.status === "approved";
  const allSurplus = DB.getSurplusListings();

  const isLoggedNgo = Boolean(DB.getCurrentUser() && DB.getCurrentUser().role === "ngo");
  let html = `
    <div class="card">
      <div class="flex-between flex-wrap mb-1">
        <span class="badge ${approved ? "badge-veg" : ngo.status === "rejected" ? "badge-nonveg" : "badge-both"}">Status: ${escapeHTML(ngo.status)}</span>
        <span class="demo-pill">${t("demo_badge")}</span>
      </div>
      <h2>${escapeHTML(ngo.orgName)}</h2>
      ${!isLoggedNgo ? `
        <div class="field mt-1" style="margin-bottom:0;">
          <label class="text-xs text-muted">Preview demo NGO account (guest view)</label>
          <select class="select" onchange="activeNgoId=this.value;renderNGO()">${switcher}</select>
        </div>
      ` : ""}
    </div>
    <div class="notice notice-warn text-sm">⚠️ ${t("fssai_surplus_note")}</div>
  `;

  if (!approved && (ngoTab === "available" || ngoTab === "claimed")) {
    html += `
      <div class="empty-state">
        <div class="e-ico">⏳</div>
        <h3>Waiting for Admin Approval</h3>
        <p class="text-sm mt-1">Only Admin-approved NGOs can see and claim surplus food listings. Once an Admin approves <strong>${escapeHTML(ngo.orgName)}</strong>, pickups will appear here.</p>
      </div>
    `;
    el.innerHTML = html;
    return;
  }

  if (ngoTab === "available") {
    const avail = allSurplus.filter((s) => s.status === "available");
    html += avail.length ? avail.map((s) => `
      <div class="card">
        ${s.photo ? `<img src="${escapeHTML(s.photo)}" alt="${escapeHTML(s.foodItems)}" class="photo-preview mb-1" loading="lazy" />` : ""}
        <div class="flex-between flex-wrap">
          <h3>${escapeHTML(s.foodItems)}</h3>
          <span class="badge ${s.vegType === "veg" ? "badge-veg" : "badge-nonveg"}">${s.vegType === "veg" ? "Veg" : "Non-Veg"}</span>
        </div>
        <div class="text-sm text-muted mt-1">From: <strong>${escapeHTML(s.messName)}</strong></div>
        <div class="text-sm mt-1">📦 ${s.quantity} ${escapeHTML(s.unit)} (~${s.servingsEstimate} servings)</div>
        <div class="text-xs text-muted">Cooked: ${escapeHTML(s.cookedAt)} · Safe till: ${new Date(s.safeTillISO).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</div>
        <div class="text-xs text-muted">📍 ${escapeHTML(s.pickupAddress)}</div>
        <div class="text-xs text-green mt-1">✓ Owner confirmed untouched leftover &amp; safe storage.</div>
        <button class="btn btn-success btn-block mt-2" onclick="claimListing('${s.id}')">Claim This Pickup</button>
      </div>
    `).join("") : `<div class="empty-state"><div class="e-ico">🍲</div><h3>No surplus food available right now</h3><p class="text-sm mt-1">Check back after lunch or dinner hours.</p></div>`;
  } else if (ngoTab === "claimed") {
    const mine = allSurplus.filter((s) => s.claimedByNgoId === ngo.id);
    html += mine.length ? mine.map((s) => `
      <div class="card">
        <div class="flex-between">
          <strong>${escapeHTML(s.foodItems)}</strong>
          <span class="badge ${s.status === "collected" ? "badge-veg" : s.status === "expired" ? "badge-nonveg" : "badge-blue"}">${escapeHTML(s.status)}</span>
        </div>
        <div class="text-sm text-muted mt-1">${escapeHTML(s.messName)} · ${s.quantity} ${escapeHTML(s.unit)} · ${escapeHTML(s.pickupAddress)}</div>
        ${s.status === "claimed" ? `
          <form class="stack-sm mt-2" onsubmit="markCollected(event,'${s.id}')">
            <input id="cond_${s.id}" class="input" placeholder="Confirm food condition (e.g. Hot, covered, fresh smell)" required />
            <label class="check-row"><input type="checkbox" required /> I inspected food condition at pickup.</label>
            <button type="submit" class="btn btn-success btn-block">✓ Confirm Collected</button>
          </form>
        ` : s.pickupConditionNote ? `<p class="text-xs text-muted mt-1">Condition: ${escapeHTML(s.pickupConditionNote)}</p>` : ""}
      </div>
    `).join("") : `<div class="empty-state"><p>You haven't claimed any pickups yet.</p></div>`;
  } else if (ngoTab === "impact") {
    const collected = allSurplus.filter((s) => s.claimedByNgoId === ngo.id && s.status === "collected");
    const kg = collected.reduce((sum, s) => sum + (s.unit === "kg" ? Number(s.quantity) : Number(s.quantity) * 0.35), 0);
    const serv = collected.reduce((sum, s) => sum + Number(s.servingsEstimate || 0), 0);
    const totalImpact = DB.getImpactStats();
    html += `
      <div class="impact-card">
        <h3>Your NGO Impact</h3>
        <div class="grid-2 mt-1">
          <div class="stat-box"><div class="s-val text-green">${Math.round(kg * 10) / 10} kg</div><div class="s-lbl">Collected by you</div></div>
          <div class="stat-box"><div class="s-val text-accent">${serv}</div><div class="s-lbl">Servings shared</div></div>
        </div>
      </div>
      <div class="card">
        <h3>Platform Total</h3>
        <p class="text-sm text-muted mt-1">Total collected across NutriSpot: <strong>${totalImpact.kg} kg</strong> (${totalImpact.servings} servings).</p>
      </div>
    `;
  } else {
    html += `
      <div class="card stack-sm">
        <h3>${escapeHTML(ngo.orgName)}</h3>
        <div class="text-sm text-muted">Reg No.: ${escapeHTML(ngo.regNumber)}</div>
        <div class="text-sm text-muted">Contact: ${escapeHTML(ngo.contactPerson)} · ${escapeHTML(ngo.phone)}</div>
        <div class="text-sm text-muted">Area: ${escapeHTML(ngo.serviceArea)}</div>
        <div class="text-sm text-muted">Address: ${escapeHTML(ngo.address)}</div>
        <div class="btn-row mt-1">
          ${!isLoggedNgo ? `<button class="btn btn-outline btn-sm" onclick="openAuthSheet('ngo','register')">+ Register NGO</button>` : ""}
          <button class="btn btn-secondary btn-sm" onclick="logoutAll()">${t("nav_logout")}</button>
        </div>
      </div>
    `;
  }
  el.innerHTML = html;
}

async function claimListing(id) {
  try {
    await DB.claimSurplus(id);
    showToast("Claimed! Go to My Pickups to confirm collection.", "success");
    ngoTab = "claimed";
    renderNGO();
  } catch (err) {
    showToast(err.message, "error");
    renderNGO();
  }
}

async function markCollected(e, id) {
  e.preventDefault();
  const note = document.getElementById("cond_" + id).value.trim();
  try {
    await DB.markSurplusCollected(id, activeNgoId, note);
    showToast("Marked collected! Added to impact counter.", "success");
    renderNGO();
  } catch (err) {
    showToast(err.message, "error");
  }
}
