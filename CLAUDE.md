# ReCook — project guide for Claude Code

AI-powered food waste reduction and recipe recommendation web app.
BCA Specialization Project at CHRIST University. Must connect AI with UN SDGs (primary: SDG 12.3, halve consumer food waste).
Team: Nisanth V S (Nish), Dhayaa V, Nandan H P Setty. Guide: Dr. Chanti.

The full requirements live in the Stage 2 SRS (LaTeX on Overleaf). Requirement IDs like FR5.2 below refer to it.

## Status

- **Milestone 1 — front end: DONE.** All screens work against a mock API (localStorage).
- **Milestone 2 — backend: NEXT.** FastAPI + PostgreSQL.
- **Milestone 3 — Barcode + AI.** Barcode lookup against a public product database (e.g. Open Food Facts) to add items; if the barcode isn't found, the user enters the item manually. AI generates recipes from what's in the kitchen, prioritising items close to expiry. (Replaces the earlier YOLOv8n photo-detection plan.) LLM choice: try **Google Gemini (free tier)** first; fall back to Groq / OpenRouter / local Ollama only if Gemini doesn't work out. LLM integration is parked for later; the mock generator stays until then.
- **Milestone 4 — pilot.** 10 users × 2 weeks, compare waste before/after.

## Stack

React 18 · Vite 5 · Tailwind 3 · React Router 6 · Recharts · lucide-react. Plain JS (no TypeScript).
Planned backend: Python 3.12, FastAPI, SQLAlchemy, PostgreSQL 16, barcode lookup (Open Food Facts API), an LLM for recipe generation, sentence-transformers for ingredient name matching.

```bash
npm install
npm run dev     # http://localhost:3000
npm run build
```

Demo logins: `demo@recook.app / demo123` (user, pre-seeded with data) · `admin@recook.app / admin123`.
Profile → "Reset demo data" re-seeds localStorage.

## Layout

```
src/lib/api.js      Mock API. Every function is async and has a comment naming its future endpoint
                    (e.g. // POST /inventory). Pages only talk to `api.*` — never to localStorage directly.
src/lib/ranker.js   Shelf-life estimator, urgency, recipe ranker, diet filter, ingredient name matching.
src/lib/recipeAI.js Mock AI recipe generator (stand-in for POST /recipes/generate → server-side LLM).
src/lib/barcodes.js Mock barcode product DB (stand-in for GET /products/barcode/{code} → Open Food Facts).
src/lib/data.js     Seed ingredient master table (shelf life room/fridge/freezer, co2e/kg, ₹/kg) + 18 recipes.
src/lib/auth.jsx    Auth context (user, login, register, logout).
src/components/     Layout (sidebar desktop / bottom tabs mobile), RecipeCard, ItemForm, ui.jsx primitives.
src/pages/          One file per route. Routes are in src/App.jsx; /app/* is behind <Protected>.
```

## Core logic (keep in sync with SRS Section 4)

- Expiry = purchase date + shelf life for the storage type (FR4.1). User can override (FR4.2).
- urgency(item) = clip(1 − daysLeft / totalShelfLife, 0, 1)
- Match M = share of recipe ingredients in inventory. Urgency U = mean urgency of used items.
- Score S = 0.6·M + 0.4·U (`ALPHA` in ranker.js). Recipes conflicting with diet prefs are hidden.
- Past-expiry items are excluded from ranking and shown under "Check these", never auto-deleted (FR6.3).
- Scan page: barcode (camera via BarcodeDetector, or typed) → product lookup → confirm in ItemForm. Unknown barcode → user enters it by hand and the code is remembered for them. Loose produce is added by hand.
- AI recipes load automatically on the Recipes page ("Made for your kitchen"), cached per user and regenerated when the kitchen or diet changes. The LLM is provider-agnostic and called only from the backend (`LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL`); the key never reaches the browser. The server must reject ingredients not in the user's inventory (staples aside).
- Leftover Loop: leftovers are inventory items with `ingredientId: 'leftover-dish'` plus a `label` (e.g. "Sambar"), shelf life 2 days fridge / 30 freezer. Logged from the "I cooked this" flow or the Kitchen page; reuse ideas live in `src/lib/leftovers.js`. "Ate it" writes an `eaten` log with 0 kg (the ingredients were already counted as cooked); throwing it away counts as waste.
- Smart buying advice (`api.buyingAdvice`, future GET /insights/buying): last 4 weeks of logs → usual amount used per week and share wasted per ingredient. Shown on the Shopping page; "buy less" when ≥25% was thrown away.
- Cooking a recipe deducts the nearest-expiry stock first and writes `cooked` logs; discarding writes `discarded` logs with a reason. The Impact page is computed only from these logs.

## Milestone 2 plan (backend)

1. Create `backend/` (FastAPI). Tables per SRS Section 8: users, ingredients, inventory, recipes, recipe_ingredients, consumption_log (+ favourites, shopping_items).
2. Seed `ingredients` and `recipes` from `src/lib/data.js`.
3. JWT auth with bcrypt-hashed passwords (FR1.2, FR1.3).
4. Implement endpoints named in the comments in `src/lib/api.js`, returning the same JSON shapes.
5. Move ranking server-side (`GET /recipes/recommendations`) using the same formula.
6. In `api.js`, replace each mock body with `fetch(API_BASE + ...)`. `API_BASE` reads `VITE_API_URL`.
7. Keep the mock as a fallback behind a flag so the demo still works offline.

## Conventions

- Design tokens are in `tailwind.config.js` (leaf = brand green, tomato = urgent/waste, turmeric = soon, cream/paper/ink/line). Use them, don't add raw hex colours in components.
- Shared classes in `src/index.css`: `.card .btn-primary .btn-secondary .btn-ghost .btn-danger .input .label .chip`.
- Must work at 360px wide with no horizontal scroll. Mobile content needs `pb-28` clearance for the bottom tab bar (handled in Layout).
- Indian context: ₹, Indian dishes, regional ingredient aliases (thakkali, palak, …) in `data.js`.
- Copy is plain and friendly; no jargon in the UI.
