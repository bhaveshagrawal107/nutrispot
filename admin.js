// ==========================================================================
// MESSFINDER - SIMPLE ADMIN PANEL
// Approves / rejects NGOs and marks owner FSSAI numbers as checked.
// ==========================================================================

let adminTab = "ngos";

document.addEventListener("DOMContentLoaded", () => {
  if (!enforcePortalLock("admin")) return;
  renderAdmin();
});
window.addEventListener("messfinder:langchange", renderAdmin);
window.addEventListener("nutrispot:synced", () => {
  if (!enforcePortalLock("admin")) return;
  syncLockedPortalUI();
  renderAdmin();
});

function renderAdmin() {
  document.querySelectorAll(".bnav-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === adminTab));
  const el = document.getElementById("adminContent");
  const ngos = DB.getNGOs();
  const messes = DB.getMesses();
  const surplus = DB.getSurplusListings();
  const impact = DB.getImpactStats();

  let html = `
    <div class="flex-between flex-wrap">
      <div>
        <h2>🛡️ Admin Panel</h2>
        <p class="text-xs text-muted">Approve NGOs &amp; review owner-provided FSSAI numbers.</p>
      </div>
      <span class="demo-pill">${t("demo_badge")}</span>
    </div>
  `;

  if (adminTab === "ngos") {
    html += ngos.map((n) => `
      <div class="card">
        <div class="flex-between flex-wrap mb-1">
          <strong>${escapeHTML(n.orgName)}</strong>
          <span class="badge ${n.status === "approved" ? "badge-veg" : n.status === "rejected" ? "badge-nonveg" : "badge-both"}">${escapeHTML(n.status)}</span>
        </div>
        <div class="text-xs text-muted">Reg: ${escapeHTML(n.regNumber)} · ${escapeHTML(n.contactPerson)} (${escapeHTML(n.phone)})</div>
        <div class="text-xs text-muted">Area: ${escapeHTML(n.serviceArea)}</div>
        <div class="btn-row mt-2">
          ${n.status !== "approved" ? `<button class="btn btn-success btn-sm" onclick="DB.setNGOStatus('${n.id}','approved');showToast('NGO approved!','success');renderAdmin()">✓ Approve</button>` : ""}
          ${n.status !== "rejected" ? `<button class="btn btn-danger btn-sm" onclick="DB.setNGOStatus('${n.id}','rejected');showToast('NGO rejected.','info');renderAdmin()">✕ Reject</button>` : ""}
        </div>
      </div>
    `).join("") || `<div class="empty-state"><p>No NGOs registered.</p></div>`;
  } else if (adminTab === "fssai") {
    html += `<div class="notice notice-info text-sm">Owner FSSAI numbers are shown to students as <strong>"owner-provided"</strong> until an Admin manually checks them here.</div>`;
    html += messes.map((m) => `
      <div class="card">
        <div class="flex-between flex-wrap mb-1">
          <strong>${escapeHTML(m.name)}</strong>
          <span class="badge ${m.fssaiStatus === "verified" ? "badge-veg" : "badge-both"}">${m.fssaiStatus === "verified" ? "Checked by Admin" : "Owner-provided"}</span>
        </div>
        <div class="text-sm text-muted">FSSAI No.: <strong>${escapeHTML(m.fssaiNumber || "Not provided")}</strong></div>
        <div class="btn-row mt-1">
          ${m.fssaiStatus !== "verified" ? `<button class="btn btn-success btn-sm" onclick="markFSSAI('${m.id}','verified')">Mark Checked</button>` : `<button class="btn btn-secondary btn-sm" onclick="markFSSAI('${m.id}','owner-provided')">Set Owner-provided</button>`}
        </div>
      </div>
    `).join("");
  } else if (adminTab === "surplus") {
    html += surplus.map((s) => `
      <div class="card">
        <div class="flex-between">
          <strong>${escapeHTML(s.foodItems)}</strong>
          <span class="badge ${s.status === "collected" ? "badge-veg" : s.status === "expired" ? "badge-nonveg" : s.status === "claimed" ? "badge-blue" : "badge-accent"}">${escapeHTML(s.status)}</span>
        </div>
        <div class="text-xs text-muted mt-1">${escapeHTML(s.messName)} · ${s.quantity} ${escapeHTML(s.unit)}${s.claimedByNgoName ? " · NGO: " + escapeHTML(s.claimedByNgoName) : ""}</div>
      </div>
    `).join("") || `<div class="empty-state"><p>No surplus listings.</p></div>`;
  } else {
    html += `
      <div class="grid-2">
        <div class="stat-box"><div class="s-val">${messes.length}</div><div class="s-lbl">Messes</div></div>
        <div class="stat-box"><div class="s-val">${ngos.filter((n) => n.status === "approved").length}/${ngos.length}</div><div class="s-lbl">Approved NGOs</div></div>
        <div class="stat-box"><div class="s-val text-green">${impact.kg} kg</div><div class="s-lbl">Collected Food</div></div>
        <div class="stat-box"><div class="s-val text-accent">${impact.servings}</div><div class="s-lbl">Servings Donated</div></div>
      </div>
      <div class="card">
        <h3>Demo Controls</h3>
        <button class="btn btn-danger btn-block mt-1" onclick="resetDemoWithConfirm()">↺ Reset All Demo Data</button>
      </div>
    `;
  }
  el.innerHTML = html;
}

function markFSSAI(messId, status) {
  const m = DB.getMessById(messId);
  if (m) {
    m.fssaiStatus = status;
    m.fssaiCheckedAt = status === "verified" ? todayISO() : null;
    DB.saveMess(m);
    showToast("FSSAI status updated!", "success");
    renderAdmin();
  }
}
