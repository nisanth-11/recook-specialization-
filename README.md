# ReCook: Web Front End (Milestone 1)

AI-powered food waste reduction and recipe recommendation system.
BCA Specialization Project, CHRIST (Deemed to be University). Supports UN SDG 12.3.

Team: Nisanth V S (2441640) · Dhayaa V (2441620) · Nandan H P Setty (2441665)
Guide: Dr. Chanti

## Run it

```bash
npm install
npm run dev          # opens http://localhost:3000
```

Demo logins (also shown on the login page):

| Role  | Email              | Password |
|-------|--------------------|----------|
| User  | demo@recook.app    | demo123  |
| Admin | admin@recook.app   | admin123 |

The demo account comes pre-filled with a kitchen and 6 weeks of history so every screen has data.
Use **Profile → Reset demo data** to start over.

## What's in Milestone 1

Everything the user sees, working end to end against a **mock API** that stores data in the browser (localStorage).

| Screen | Route | SRS requirement |
|---|---|---|
| Landing page | `/` | — |
| Login / Register | `/login`, `/register` | FR1.1 – FR1.3 |
| Home: "use these first" + top recipes | `/app` | FR2.3, FR5 |
| Kitchen inventory (sorted by expiry, filters, edit, discard with reason, "Check these" for past-date items) | `/app/inventory` | FR2, FR4.1, FR4.2, FR6.2, FR6.3 |
| Scan groceries (photo → detections with confidence → confirm/correct → save) | `/app/scan` | FR3.1 – FR3.4 |
| Recipes ranked by `S = 0.6·Match + 0.4·Urgency`, diet filter, favourites | `/app/recipes` | FR5.1 – FR5.5 |
| Recipe detail: have/missing, "I cooked this" (deducts inventory, logs it), add missing to shopping list | `/app/recipes/:id` | FR2.4, FR5.4, FR6.1, FR8.1 |
| Impact dashboard: kg used vs wasted per week, ₹ and CO₂e estimates, waste by category and reason | `/app/impact` | FR7.1 – FR7.3 |
| Shopping list (warns if you already have it) | `/app/shopping` | FR8.1, FR8.2 |
| Profile: diet, household size, expiry reminders (browser notifications) | `/app/profile` | FR1.4, FR4.3 |
| Admin: edit shelf-life table, add/remove recipes, stats | `/app/admin` | FR9.1, FR9.2 |

Responsive: sidebar on desktop, bottom tab bar on phones.

## Project structure

```
src/
├── lib/
│   ├── api.js        ← mock API. Every function names the FastAPI endpoint it will call.
│   ├── data.js       ← seed ingredients (shelf life, CO₂e, price) and 18 recipes
│   ├── ranker.js     ← shelf-life estimator, urgency, match/score ranker, diet filter, name matching
│   └── auth.jsx      ← login state (React context)
├── components/       ← Layout, RecipeCard, ItemForm, shared UI (badges, modal, stats)
└── pages/            ← one file per screen
```

## Next milestones

- **Milestone 2: Backend.** FastAPI + PostgreSQL using the schema in the SRS (Section 8).
  Replace the body of each function in `src/lib/api.js` with a `fetch()` to `API_BASE`
  (set `VITE_API_URL` in a `.env` file). The return shapes are already what the pages expect.
  Move `ranker.js` logic to the backend so ranking happens server-side.
- **Milestone 3: AI.** Train YOLOv8n for ingredient detection and serve it at `POST /api/vision/detect`
  (replaces `api.detect`). Swap alias-based name matching for sentence embeddings.
- **Milestone 4: Pilot and evaluation.** 10 users for 2 weeks, then compare waste before and after (SRS Section 4.4).

## Tech

React 18 · Vite 5 · Tailwind CSS 3 · React Router 6 · Recharts · Lucide icons
