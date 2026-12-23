// ==========================================================================
// MESSFINDER - SERVERLESS AI NUTRITION ESTIMATE ENDPOINT
// Called ONLY for dishes NOT found in the official INDB table.
// Runs on Netlify Functions using Netlify AI Gateway so NO API key is ever
// stored in the website's client-side code!
//
// Route: POST /api/estimate-nutrition
// ==========================================================================

import type { Config, Context } from "@netlify/functions";
import { GoogleGenAI } from "@google/genai";

const MODEL_ID = "gemini-3.8-flash";

const REQUIRED_KEYS = [
  "energy_kcal",
  "protein_g",
  "carb_g",
  "fat_g",
  "fibre_g",
  "vita_ug",
  "vitc_mg",
  "vitb12_ug",
  "folate_ug",
  "iron_mg",
  "calcium_mg",
  "zinc_mg"
] as const;

type NullableNumber = number | null;

function sanitizeNumber(v: unknown): NullableNumber {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100) / 100;
}

export default async (req: Request, _context: Context) => {
  if (req.method !== "POST") {
    return Response.json({ error: "Use POST with JSON body." }, { status: 405 });
  }

  let body: { dishName?: string; servingGrams?: number; category?: string; description?: string };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON request body." }, { status: 400 });
  }

  const dishName = String(body.dishName || "").trim();
  const servingGrams = Number(body.servingGrams || 100);
  const category = String(body.category || "").trim();
  const description = String(body.description || "").trim();

  if (!dishName || dishName.length > 120) {
    return Response.json({ error: "Please provide a valid dish name (1–120 characters)." }, { status: 400 });
  }
  if (!Number.isFinite(servingGrams) || servingGrams <= 0 || servingGrams > 3000) {
    return Response.json({ error: "Serving weight must be between 1 and 3000 grams." }, { status: 400 });
  }

  // Check if Netlify AI Gateway (or a server env GEMINI_API_KEY) is active.
  // Never fall back to inventing fake numbers!
  const hasGemini = Boolean(Netlify.env.get("GEMINI_API_KEY") || Netlify.env.get("GOOGLE_GEMINI_BASE_URL"));
  if (!hasGemini) {
    return Response.json(
      {
        error: "AI estimate server is not active yet. Set up Netlify AI Gateway (or server GEMINI_API_KEY env var) and redeploy. No values were invented.",
        code: "AI_NOT_CONFIGURED"
      },
      { status: 503 }
    );
  }

  const prompt = [
    `You are a careful food composition assistant for Indian college mess meals.`,
    `Estimate typical ingredients and nutrient values PER 100 GRAMS of the cooked dish below:`,
    `- Dish name: ${dishName}`,
    `- Reference serving weight: ${servingGrams} g`,
    category ? `- Category: ${category}` : "",
    description ? `- Description: ${description}` : "",
    ``,
    `Rules:`,
    `1. Return ONLY a valid JSON object matching this exact schema (no markdown fences):`,
    `{`,
    `  "ingredients": [{"name": "string", "approxGramsPer100g": number}],`,
    `  "per100g": {`,
    `    "energy_kcal": number|null, "protein_g": number|null, "carb_g": number|null,`,
    `    "fat_g": number|null, "fibre_g": number|null, "vita_ug": number|null,`,
    `    "vitc_mg": number|null, "vitb12_ug": number|null, "folate_ug": number|null,`,
    `    "iron_mg": number|null, "calcium_mg": number|null, "zinc_mg": number|null`,
    `  },`,
    `  "notes": "short honest caveat"`,
    `}`,
    `2. Use null (NOT 0) for any nutrient you cannot reasonably estimate or are unsure about.`,
    `3. For strictly plant-based dishes without dairy/egg/meat, vitb12_ug may be null unless fortified.`,
    `4. Never invent precision; keep reasonable estimates rounded to 1–2 decimals.`
  ].filter(Boolean).join("\n");

  try {
    // Official SDK instantiated with no key -> Netlify AI Gateway injects GEMINI_API_KEY & GOOGLE_GEMINI_BASE_URL
    const ai = new GoogleGenAI({});
    const result = await ai.models.generateContent({
      model: MODEL_ID,
      contents: prompt,
      config: {
        responseMimeType: "application/json"
      }
    });

    const text = (result.text || "").trim();
    const cleaned = text.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
    const parsed = JSON.parse(cleaned);

    const per100g: Record<string, NullableNumber> = {};
    for (const k of REQUIRED_KEYS) {
      per100g[k] = sanitizeNumber(parsed?.per100g?.[k]);
    }

    const ingredients = Array.isArray(parsed?.ingredients)
      ? parsed.ingredients.slice(0, 15).map((ing: { name?: string; approxGramsPer100g?: unknown }) => ({
          name: String(ing?.name || "").trim().slice(0, 60),
          approxGramsPer100g: sanitizeNumber(ing?.approxGramsPer100g)
        })).filter((ing: { name: string }) => ing.name)
      : [];

    return Response.json({
      source: "ai",
      label: "AI estimate",
      model: MODEL_ID,
      dishName,
      servingGrams,
      ingredients,
      per100g,
      notes: String(parsed?.notes || "AI estimate based on typical recipe; confirm exact ingredients with the cook.").slice(0, 240)
    });
  } catch (err) {
    return Response.json(
      { error: `AI estimate failed: ${err instanceof Error ? err.message : "Unknown error"}` },
      { status: 500 }
    );
  }
};

export const config: Config = {
  path: "/api/estimate-nutrition",
  method: "POST",
  rateLimit: {
    action: "rate_limit",
    aggregateBy: "ip",
    windowSize: 60,
    windowLimit: 10
  }
};
