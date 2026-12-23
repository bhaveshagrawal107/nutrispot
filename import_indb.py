"""
MessFinder - Official INDB Importer Script
Converts the official Indian Nutrient Databank (INDB.xlsx) into js/indb-data.js.
Preserves missing/blank/NA/N/Tr cells as null ("Not available") — NEVER invents values or zeros!
Note: INDB.xlsx does not include Vitamin B12, so vitB12 is always stored as null.

Source & Attribution:
  Vijayakumar, A., et al. (2024). "Development of an Indian Food Composition Database."
  Current Developments in Nutrition. GitHub: lindsayjaacks/Indian-Nutrient-Databank-INDB-
"""
import json, math, os, sys, zipfile
import xml.etree.ElementTree as ET

XLSX_PATH = sys.argv[1] if len(sys.argv) > 1 else r"C:\Users\HP\.gemini\antigravity\brain\18b65e43-7a2a-4ee4-9eac-3d5020a80a72\scratch\indb\INDB.xlsx"
OUT_PATH = sys.argv[2] if len(sys.argv) > 2 else r"C:\Users\HP\.gemini\antigravity\scratch\MessFinder\js\indb-data.js"

NS = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}

def parse_num(raw):
    if raw is None:
        return None
    s = str(raw).strip()
    if s == "" or s.upper() in ("NA", "N/A", "N", "TR", "ND", "-", "NULL"):
        return None
    try:
        v = float(s)
        if not math.isfinite(v) or v < 0:
            return None
        return round(v, 2)
    except ValueError:
        return None

with zipfile.ZipFile(XLSX_PATH) as z:
    shared = []
    if "xl/sharedStrings.xml" in z.namelist():
        ss = ET.fromstring(z.read("xl/sharedStrings.xml"))
        for si in ss.findall("m:si", NS):
            shared.append("".join(t.text or "" for t in si.findall(".//m:t", NS)))

    sheet1 = ET.fromstring(z.read("xl/worksheets/sheet1.xml"))
    rows = sheet1.findall(".//m:sheetData/m:row", NS)

    def read_row(r):
        out = {}
        for c in r.findall("m:c", NS):
            ref = "".join(ch for ch in c.attrib["r"] if ch.isalpha())
            t = c.attrib.get("t")
            v = c.find("m:v", NS)
            if v is None:
                is_el = c.find("m:is", NS)
                val = "".join(x.text or "" for x in is_el.findall(".//m:t", NS)) if is_el is not None else ""
            elif t == "s":
                val = shared[int(v.text)]
            else:
                val = v.text
            out[ref] = val
        return out

    hdr = read_row(rows[0])
    col = {v.strip(): k for k, v in hdr.items()}

    def get(row, name):
        ref = col.get(name)
        return row.get(ref, "") if ref else ""

    records = []
    for r in rows[1:]:
        d = read_row(r)
        code = get(d, "food_code").strip()
        name = get(d, "food_name").strip()
        if not code or not name:
            continue

        kcal = parse_num(get(d, "energy_kcal"))
        prot = parse_num(get(d, "protein_g"))
        carb = parse_num(get(d, "carb_g"))
        fat = parse_num(get(d, "fat_g"))
        fibre = parse_num(get(d, "fibre_g"))
        vita = parse_num(get(d, "vita_ug"))
        vitc = parse_num(get(d, "vitc_mg"))
        # Vitamin B12 is not included in INDB.xlsx -> always None (shown as "Not available")
        vitb12 = parse_num(get(d, "vitb12_ug"))
        folate = parse_num(get(d, "folate_ug"))
        iron = parse_num(get(d, "iron_mg"))
        calcium = parse_num(get(d, "calcium_mg"))
        zinc = parse_num(get(d, "zinc_mg"))

        serving_unit = (get(d, "servings_unit") or "").strip()
        unit_kcal = parse_num(get(d, "unit_serving_energy_kcal"))
        g_per_unit = None
        if kcal and kcal > 0 and unit_kcal and unit_kcal > 0:
            est = (unit_kcal / kcal) * 100.0
            if 5 <= est <= 600:
                g_per_unit = round(est, 1)

        # Compact positional tuple to keep bundle tiny on slow mobile data:
        # [code, name, kcal, protein_g, carb_g, fat_g, fibre_g, vitA_ug, vitC_mg, vitB12_ug, folate_ug, iron_mg, calcium_mg, zinc_mg, servingUnit, gPerUnit]
        records.append([
            code, name, kcal, prot, carb, fat, fibre,
            vita, vitc, vitb12, folate, iron, calcium, zinc,
            serving_unit, g_per_unit
        ])

os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)
header_comment = """// ==========================================================================
// MESSFINDER - INDIAN NUTRIENT DATABANK (INDB) PER 100 g DATASET
// Generated directly from official INDB.xlsx (1,014 Indian recipes) via
// scripts/import_indb.py. Missing nutrients are strictly null ("Not available").
// Note: Vitamin B12 is NOT present in INDB.xlsx, so it is null for all rows.
//
// Attribution:
//   Indian Nutrient Databank (INDB) — Anuvaad / Vijayakumar et al. (2024),
//   Current Developments in Nutrition. GitHub: lindsayjaacks/Indian-Nutrient-Databank-INDB-
//   Underlying sources include ICMR-NIN IFCT 2017/2004, UK CoFID 2021, USDA FDC.
//
// Tuple format:
//   [0] code, [1] name, [2] energy_kcal, [3] protein_g, [4] carb_g, [5] fat_g,
//   [6] fibre_g, [7] vita_ug, [8] vitc_mg, [9] vitb12_ug (null in INDB),
//   [10] folate_ug, [11] iron_mg, [12] calcium_mg, [13] zinc_mg,
//   [14] servings_unit, [15] g_per_unit (derived from unit_serving_energy_kcal / energy_kcal * 100)
// ==========================================================================
const INDB_META = {
  source: "INDB",
  label: "Indian Nutrient Databank (INDB)",
  citation: "Vijayakumar et al. (2024), Current Developments in Nutrition / Anuvaad",
  repoUrl: "https://github.com/lindsayjaacks/Indian-Nutrient-Databank-INDB-",
  count: """ + str(len(records)) + """,
  vitB12Note: "Vitamin B12 is not included in INDB.xlsx, so it displays as Not available."
};
const INDB_ROWS = """

with open(OUT_PATH, "w", encoding="utf-8") as f:
    f.write(header_comment)
    json.dump(records, f, ensure_ascii=False, separators=(",", ":"))
    f.write(";\n")

print(f"Wrote {len(records)} INDB records to {OUT_PATH} ({os.path.getsize(OUT_PATH):,} bytes)")
