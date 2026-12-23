// ==========================================================================
// MESSFINDER - NUTRITION CALCULATION ENGINE (INDB + Server AI Estimate)
//
// Formula:
//   Nutrient = value_per_100g * serving_grams / 100
//   Meal Total = sum of all items (missing values stay null -> "Not available",
//                NEVER 0, and any missing value marks the total "Incomplete").
//
// Data sources:
//   1. Official INDB (indb-data.js, 1,014 Indian recipes) — primary!
//      Note: Vitamin B12 is not in INDB.xlsx, so vitb12_ug is null.
//   2. Custom imported INDB rows (localStorage key: mf_v2_indb_custom)
//   3. Server-side AI Estimate (/api/estimate-nutrition) — ONLY for dishes
//      not in INDB. Labelled "AI estimate". No API key ever lives in client JS.
// ==========================================================================

const NUTRIENT_FIELDS = [
  { key: "energy_kcal", label: "Calories", short: "Cal", unit: "kcal", dec: 0, group: "macro" },
  { key: "protein_g", label: "Protein", short: "Prot", unit: "g", dec: 1, group: "macro" },
  { key: "carb_g", label: "Carbohydrates", short: "Carbs", unit: "g", dec: 1, group: "macro" },
  { key: "fat_g", label: "Fat", short: "Fat", unit: "g", dec: 1, group: "macro" },
  { key: "fibre_g", label: "Fibre", short: "Fibre", unit: "g", dec: 1, group: "macro" },
  { key: "vita_ug", label: "Vitamin A", short: "Vit A", unit: "µg", dec: 1, group: "vitamin" },
  { key: "vitc_mg", label: "Vitamin C", short: "Vit C", unit: "mg", dec: 1, group: "vitamin" },
  { key: "vitb12_ug", label: "Vitamin B12", short: "Vit B12", unit: "µg", dec: 2, group: "vitamin" },
  { key: "folate_ug", label: "Folate", short: "Folate", unit: "µg", dec: 1, group: "vitamin" },
  { key: "iron_mg", label: "Iron", short: "Iron", unit: "mg", dec: 2, group: "mineral" },
  { key: "calcium_mg", label: "Calcium", short: "Calc", unit: "mg", dec: 1, group: "mineral" },
  { key: "zinc_mg", label: "Zinc", short: "Zinc", unit: "mg", dec: 2, group: "mineral" }
];

const CUSTOM_INDB_KEY = "mf_v2_indb_custom";
let _indbIndexCache = null;

function _tupleToEntry(row, isCustom = false) {
  return {
    code: row[0],
    name: row[1],
    per100g: {
      energy_kcal: row[2] ?? null,
      protein_g: row[3] ?? null,
      carb_g: row[4] ?? null,
      fat_g: row[5] ?? null,
      fibre_g: row[6] ?? null,
      vita_ug: row[7] ?? null,
      vitc_mg: row[8] ?? null,
      vitb12_ug: row[9] ?? null,
      folate_ug: row[10] ?? null,
      iron_mg: row[11] ?? null,
      calcium_mg: row[12] ?? null,
      zinc_mg: row[13] ?? null
    },
    servingUnit: row[14] || "",
    gPerUnit: row[15] ?? null,
    isCustom
  };
}

function getCustomINDBRows() {
  try {
    const raw = localStorage.getItem(CUSTOM_INDB_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

function getAllINDBEntries() {
  if (_indbIndexCache) return _indbIndexCache;
  const base = (typeof INDB_ROWS !== "undefined" && Array.isArray(INDB_ROWS)) ? INDB_ROWS.map((r) => _tupleToEntry(r, false)) : [];
  const custom = getCustomINDBRows().map((r) => _tupleToEntry(r, true));
  _indbIndexCache = [...custom, ...base];
  return _indbIndexCache;
}

function getINDBByCode(code) {
  if (!code) return null;
  const c = String(code).trim().toUpperCase();
  return getAllINDBEntries().find((e) => String(e.code).toUpperCase() === c) || null;
}

function searchINDB(query, limit = 25) {
  const q = (query || "").trim().toLowerCase();
  const all = getAllINDBEntries();
  if (!q) return all.slice(0, limit);
  const terms = q.split(/\s+/).filter(Boolean);
  const matches = all.filter((e) => {
    const hay = `${e.name} ${e.code}`.toLowerCase();
    return terms.every((tm) => hay.includes(tm));
  });
  // Prefer names starting with query
  matches.sort((a, b) => {
    const as = a.name.toLowerCase().startsWith(q) ? 0 : 1;
    const bs = b.name.toLowerCase().startsWith(q) ? 0 : 1;
    return as - bs || a.name.length - b.name.length;
  });
  return matches.slice(0, limit);
}

// Import a CSV file exported from INDB.xlsx (preserves blanks/NA/N/Tr as null!)
function importCustomINDBCSV(csvText) {
  const lines = String(csvText || "").split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) throw new Error("CSV needs a header row and at least one dish row.");

  // Simple RFC-4180 CSV line parser
  const parseLine = (line) => {
    const out = [];
    let cur = "", inQ = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQ && line[i + 1] === '"') { cur += '"'; i++; }
        else inQ = !inQ;
      } else if (ch === "," && !inQ) { out.push(cur); cur = ""; }
      else cur += ch;
    }
    out.push(cur);
    return out;
  };

  const hdr = parseLine(lines[0]).map((h) => h.trim().toLowerCase());
  const idx = (...names) => {
    for (const n of names) { const i = hdr.indexOf(n); if (i >= 0) return i; }
    return -1;
  };
  const iCode = idx("food_code", "code");
  const iName = idx("food_name", "name", "dish_name");
  if (iName < 0) throw new Error("CSV must have a 'food_name' column.");

  const toNum = (val) => {
    if (val === undefined || val === null) return null;
    const s = String(val).trim();
    if (!s || ["na", "n/a", "n", "tr", "nd", "-", "null"].includes(s.toLowerCase())) return null;
    const n = Number(s);
    return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
  };

  const imported = [];
  for (let r = 1; r < lines.length; r++) {
    const cols = parseLine(lines[r]);
    const name = (cols[iName] || "").trim();
    if (!name) continue;
    const code = iCode >= 0 && cols[iCode] ? cols[iCode].trim() : `CUST${r}`;
    const kcal = toNum(cols[idx("energy_kcal", "calories", "kcal")]);
    const unitKcal = toNum(cols[idx("unit_serving_energy_kcal")]);
    let gPerUnit = toNum(cols[idx("g_per_unit", "grams_per_piece")]);
    if (gPerUnit == null && kcal && unitKcal) {
      const est = (unitKcal / kcal) * 100;
      if (est >= 5 && est <= 600) gPerUnit = Math.round(est * 10) / 10;
    }
    imported.push([
      code, name, kcal,
      toNum(cols[idx("protein_g", "protein")]),
      toNum(cols[idx("carb_g", "carbs", "carbohydrates_g")]),
      toNum(cols[idx("fat_g", "fat")]),
      toNum(cols[idx("fibre_g", "fiber_g", "fibre")]),
      toNum(cols[idx("vita_ug", "vit_a_ug", "vitamin_a_ug")]),
      toNum(cols[idx("vitc_mg", "vit_c_mg", "vitamin_c_mg")]),
      toNum(cols[idx("vitb12_ug", "vit_b12_ug", "vitamin_b12_ug")]),
      toNum(cols[idx("folate_ug", "folate")]),
      toNum(cols[idx("iron_mg", "iron")]),
      toNum(cols[idx("calcium_mg", "calcium")]),
      toNum(cols[idx("zinc_mg", "zinc")]),
      (cols[idx("servings_unit", "serving_unit")] || "").trim(),
      gPerUnit
    ]);
  }
  if (!imported.length) throw new Error("No valid dish rows found in CSV.");
  const merged = [...imported, ...getCustomINDBRows().filter((old) => !imported.some((n) => n[0] === old[0]))];
  localStorage.setItem(CUSTOM_INDB_KEY, JSON.stringify(merged));
  _indbIndexCache = null;
  return imported.length;
}

// Gram conversion calculator (ALWAYS returns exact formula string!)
function convertServingToGrams(servingWeight, unit, opts = {}) {
  const w = Number(servingWeight) || 0;
  const u = String(unit || "g").toLowerCase();
  if (w <= 0) return { grams: 0, formula: "Invalid serving weight", factor: 0, factorSource: "" };

  if (u === "g" || u === "gram" || u === "grams") {
    return { grams: Math.round(w * 10) / 10, formula: `${w} g (direct)`, factor: 1, factorSource: "direct grams" };
  }
  if (u === "ml") {
    const density = Number(opts.mlDensity) > 0 ? Number(opts.mlDensity) : 1.0;
    const g = Math.round(w * density * 10) / 10;
    const src = opts.mlDensity && Number(opts.mlDensity) !== 1 ? "owner density" : "default 1.0 g/ml";
    return { grams: g, formula: `${w} ml × ${density} g/ml = ${g} g (${src})`, factor: density, factorSource: src };
  }
  // Pieces
  const indbG = opts.indbGPerUnit && Number(opts.indbGPerUnit) > 0 ? Number(opts.indbGPerUnit) : null;
  const gPerPc = Number(opts.gramsPerPiece) > 0 ? Number(opts.gramsPerPiece) : (indbG || 50);
  const src = Number(opts.gramsPerPiece) > 0
    ? "owner entered"
    : indbG
      ? `INDB ${opts.servingUnitLabel || "piece"}`
      : "default 50 g/pc — edit if needed";
  const g = Math.round(w * gPerPc * 10) / 10;
  return { grams: g, formula: `${w} pcs × ${gPerPc} g/pc = ${g} g (${src})`, factor: gPerPc, factorSource: src };
}

// Extra helping helper (3 states: "free" | "paid" | "unavailable")
function getExtraHelpingState(item) {
  if (!item) return "unavailable";
  if (item.extraHelping === "free" || item.extraHelping === "paid" || item.extraHelping === "unavailable") {
    return item.extraHelping;
  }
  if (item.extraSabjiFree === true) return "free";
  if (item.extraSabjiNote && /₹|\d|paid|extra/i.test(item.extraSabjiNote)) return "paid";
  return "unavailable";
}

function renderExtraHelpingBadge(item) {
  const st = getExtraHelpingState(item);
  const note = item && item.extraSabjiNote ? ` (${escapeHTML(item.extraSabjiNote)})` : "";
  if (st === "free") return `<span class="badge badge-veg">✓ Extra helping: Free${note}</span>`;
  if (st === "paid") return `<span class="badge badge-both">₹ Extra helping: Paid${note}</span>`;
  return `<span class="badge badge-muted">✕ Extra helping: Not available</span>`;
}

// Core per-item nutrition computation: value_per_100g * serving_grams / 100
function computeItemNutrition(item) {
  const indb = item && item.indbCode ? getINDBByCode(item.indbCode) : null;
  const conv = convertServingToGrams(item && item.servingWeight, item && item.unit, {
    mlDensity: item && item.mlDensity,
    gramsPerPiece: item && item.gramsPerPiece,
    indbGPerUnit: indb ? indb.gPerUnit : null,
    servingUnitLabel: indb ? indb.servingUnit : "piece"
  });

  let source = "missing";
  let sourceLabel = "Not available";
  let per100g = null;
  let ingredients = [];

  if (item && item.nutritionSource === "ai" && item.aiPer100g) {
    source = "ai";
    sourceLabel = "AI estimate";
    per100g = item.aiPer100g;
    ingredients = Array.isArray(item.aiIngredients) ? item.aiIngredients : [];
  } else if (indb) {
    source = "indb";
    sourceLabel = `INDB (${indb.code})`;
    per100g = indb.per100g;
  }

  const values = {};
  const missingKeys = [];
  NUTRIENT_FIELDS.forEach((f) => {
    const base = per100g ? per100g[f.key] : null;
    if (base === null || base === undefined || !Number.isFinite(Number(base)) || conv.grams <= 0) {
      values[f.key] = null;
      missingKeys.push(f.key);
    } else {
      values[f.key] = (Number(base) * conv.grams) / 100;
    }
  });

  return {
    source,
    sourceLabel,
    indbEntry: indb,
    grams: conv.grams,
    conversionFormula: conv.formula,
    values,
    missingKeys,
    isIncomplete: missingKeys.length > 0,
    ingredients
  };
}

// Compute sum across multiple menu items (or intake records)
function computeMealNutrition(items, multiplierList = null) {
  const totals = {};
  const status = {}; // "complete" | "partial" | "missing"
  const missingNutrients = [];
  let anyAI = false;
  let anyMissingItem = false;

  const list = items || [];
  if (!list.length) {
    NUTRIENT_FIELDS.forEach((f) => { totals[f.key] = null; status[f.key] = "missing"; missingNutrients.push(f.label); });
    return { totals, status, missingNutrients, isIncomplete: true, anyAI: false, anyMissingItem: true, itemCount: 0 };
  }

  const computed = list.map((it, idx) => {
    const c = it._precomputed || computeItemNutrition(it);
    const mult = multiplierList ? Number(multiplierList[idx] ?? 1) : 1;
    if (c.source === "ai") anyAI = true;
    if (c.source === "missing") anyMissingItem = true;
    return { c, mult };
  });

  NUTRIENT_FIELDS.forEach((f) => {
    let sum = 0, valid = 0, miss = 0;
    computed.forEach(({ c, mult }) => {
      const v = c.values[f.key];
      if (v === null || v === undefined || !Number.isFinite(Number(v))) {
        miss++;
      } else {
        sum += Number(v) * mult;
        valid++;
      }
    });
    if (valid === 0) {
      totals[f.key] = null;
      status[f.key] = "missing";
      missingNutrients.push(f.label);
    } else if (miss > 0) {
      totals[f.key] = sum;
      status[f.key] = "partial";
      missingNutrients.push(f.label);
    } else {
      totals[f.key] = sum;
      status[f.key] = "complete";
    }
  });

  return {
    totals,
    status,
    missingNutrients,
    isIncomplete: missingNutrients.length > 0 || anyMissingItem,
    anyAI,
    anyMissingItem,
    itemCount: list.length
  };
}

function formatNutrientValue(val, field, st = "complete") {
  if (val === null || val === undefined || !Number.isFinite(Number(val))) {
    return "Not available";
  }
  const num = Number(val).toFixed(field.dec);
  const suffix = st === "partial" ? "*" : "";
  return `${num} ${field.unit}${suffix}`;
}

function renderNutritionSourceBadge(source, sourceLabel) {
  if (source === "indb") return `<span class="badge badge-veg">📊 ${escapeHTML(sourceLabel || "INDB")}</span>`;
  if (source === "ai") return `<span class="badge badge-blue">🤖 AI estimate</span>`;
  return `<span class="badge badge-both">⚠️ Nutrition not available</span>`;
}

// Compact grid showing all 12 nutrients cleanly on a 360px phone screen
function renderNutritionGridHTML(values, statusMap = {}, opts = {}) {
  const showTitle = opts.title || "";
  const isIncomplete = Boolean(opts.isIncomplete);
  const missingList = opts.missingNutrients || [];
  const compact = Boolean(opts.compact);

  const renderGroup = (title, group) => {
    const fields = NUTRIENT_FIELDS.filter((f) => f.group === group);
    return `
      <div class="nut-group-title">${title}</div>
      <div class="nut-grid">
        ${fields.map((f) => {
          const val = values ? values[f.key] : null;
          const st = statusMap[f.key] || (val === null || val === undefined ? "missing" : "complete");
          const isMiss = val === null || val === undefined;
          return `
            <div class="nut-cell ${isMiss ? "nut-missing" : st === "partial" ? "nut-partial" : ""}">
              <span class="nut-lbl">${f.label}</span>
              <span class="nut-val">${formatNutrientValue(val, f, st)}</span>
            </div>
          `;
        }).join("")}
      </div>
    `;
  };

  if (compact) {
    // Macro strip for cards
    const macros = NUTRIENT_FIELDS.slice(0, 5);
    return `
      <div class="nut-macro-strip">
        ${macros.map((f) => {
          const val = values ? values[f.key] : null;
          const st = statusMap[f.key] || (val === null || val === undefined ? "missing" : "complete");
          return `<div class="nut-mchip"><strong>${val === null || val === undefined ? "N/A" : Number(val).toFixed(f.dec) + (st === "partial" ? "*" : "")}</strong><span>${f.short}${val === null || val === undefined ? "" : " " + f.unit}</span></div>`;
        }).join("")}
      </div>
      ${isIncomplete ? `<div class="text-xs text-muted mt-1">⚠️ Incomplete total (${missingList.slice(0, 3).join(", ")}${missingList.length > 3 ? "…" : ""} missing / N/A)</div>` : ""}
    `;
  }

  return `
    <div class="nut-panel">
      ${showTitle ? `<div class="flex-between flex-wrap mb-1"><strong>${escapeHTML(showTitle)}</strong>${isIncomplete ? `<span class="badge badge-both">Incomplete</span>` : `<span class="badge badge-veg">Complete</span>`}</div>` : ""}
      ${isIncomplete && missingList.length ? `<div class="notice notice-warn text-xs mb-1"><strong>Incomplete data:</strong> Missing / not available for: ${escapeHTML(missingList.join(", "))}. Partial sums are marked with <strong>*</strong> and missing cells show <strong>Not available</strong> (never 0).</div>` : ""}
      ${renderGroup("Energy & Macros", "macro")}
      ${renderGroup("Vitamins", "vitamin")}
      ${renderGroup("Minerals", "mineral")}
    </div>
  `;
}

// Call server-side Netlify Function for AI estimate (NEVER puts API keys in client code!)
async function requestAINutritionEstimate({ dishName, servingGrams, category, description }) {
  const apiBase = (typeof window !== "undefined" && window.NUTRISPOT_API_BASE)
    || (typeof location !== "undefined" && location.hostname === "bhaveshagrawal107.github.io"
      ? "https://nutrispot-app.netlify.app"
      : "");
  const res = await fetch(`${apiBase}/api/estimate-nutrition`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ dishName, servingGrams, category, description })
  });
  let data = null;
  try { data = await res.json(); } catch (e) {}
  if (!res.ok) {
    const msg = (data && data.error) || `AI server estimate failed (HTTP ${res.status}).`;
    throw new Error(msg);
  }
  return data;
}

// Lightweight inline SVG weekly bar chart (works in Dark & Light mode at 360px!)
function renderWeeklyNutritionChartSVG(dailyPoints, field) {
  // dailyPoints: [{ label: "Mon", date: "YYYY-MM-DD", value: number|null, incomplete: bool }]
  const vals = dailyPoints.map((d) => (d.value !== null && Number.isFinite(d.value) ? d.value : 0));
  const maxVal = Math.max(1, ...vals);
  const W = 320, H = 152, topPad = 24, botPad = 28, barAreaH = H - topPad - botPad;
  const slotW = W / dailyPoints.length;
  const barW = Math.min(28, slotW - 10);

  const bars = dailyPoints.map((d, i) => {
    const x = i * slotW + (slotW - barW) / 2;
    const isNull = d.value === null || !Number.isFinite(d.value);
    const h = isNull ? 4 : Math.max(4, Math.round((d.value / maxVal) * barAreaH));
    const y = topPad + barAreaH - h;
    const valTxt = isNull ? "N/A" : Number(d.value).toFixed(field.dec === 0 ? 0 : 1);
    return `
      <g>
        <rect x="${x}" y="${y}" width="${barW}" height="${h}" rx="5" fill="${isNull ? "var(--border-strong)" : d.incomplete ? "var(--amber)" : "var(--accent)"}" />
        <text x="${x + barW / 2}" y="${Math.max(12, y - 5)}" text-anchor="middle" font-size="9" font-weight="700" fill="var(--text-strong)">${valTxt}</text>
        <text x="${x + barW / 2}" y="${H - 10}" text-anchor="middle" font-size="10" font-weight="600" fill="var(--text-muted)">${escapeHTML(d.label)}</text>
      </g>
    `;
  }).join("");

  return `
    <svg viewBox="0 0 ${W} ${H}" width="100%" style="display:block;max-width:100%;" role="img" aria-label="Weekly ${escapeHTML(field.label)} chart">
      <line x1="6" y1="${topPad + barAreaH}" x2="${W - 6}" y2="${topPad + barAreaH}" stroke="var(--border-strong)" stroke-width="1" />
      ${bars}
    </svg>
    <div class="flex-between text-xs text-muted mt-1">
      <span>🟠 Complete</span>
      <span>🟡 Partial* (missing data)</span>
      <span>Unit: ${escapeHTML(field.unit)}</span>
    </div>
  `;
}
