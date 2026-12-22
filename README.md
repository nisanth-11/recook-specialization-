# ReCook

AI-powered food waste reduction and recipe recommendation web app.
BCA Specialization Project, CHRIST (Deemed to be University). Supports UN SDG 12.3.

Team: Nisanth V S (2441640) · Dhayaa V (2441620) · Nandan H P Setty (2441665)
Guide: Dr. Chanti

## Run it

You need [Node.js](https://nodejs.org) 20.19+ and [uv](https://docs.astral.sh/uv/) (it fetches Python for you). No database to install.

```bash
npm run setup        # once: installs everything
npm start            # backend on :8000 and website on http://localhost:3001
```

Port 8000 must be free. The first start creates the database and fills it with demo data.

| Role  | Email              | Password |
|-------|--------------------|----------|
| User  | demo@recook.app    | demo123  |
| Admin | admin@recook.app   | admin123 |

The demo account has a full kitchen and 6 weeks of history. Its dates are set on the day the data is loaded, so food
goes past its date as days pass: **before a demo, log in as the demo user and press Profile → Reset demo data.**

No backend? Set `VITE_USE_MOCK=true` in `.env.development` and run `npm run dev`. Everything then runs in the browser.

## Turn on real AI recipes

Without a key, "Made for your kitchen" builds recipes from templates. To use a real model (Google Gemini has a free tier):

1. Copy `backend/.env.example` to `backend/.env`.
2. Fill in `LLM_BASE_URL`, `LLM_API_KEY` and `LLM_MODEL`. The file shows the Gemini address.
3. Restart. The key stays on the server and `backend/.env` is ignored by git.

The server checks every reply: only food you really have, and nothing that breaks your diet. If the AI fails, templates take over.

## Screens

| Screen | Route | SRS |
|---|---|---|
| Landing, login, register | `/`, `/login`, `/register` | FR1.1 – FR1.3 |
| Home: use these first, cook tonight | `/app` | FR2.3, FR5 |
| Kitchen: sorted by expiry, edit, discard with a reason, leftovers | `/app/inventory` | FR2, FR4, FR6 |
| Scan: barcode → product → confirm (Open Food Facts) | `/app/scan` | FR3 |
| Recipes: AI ideas, ranked recipe book, favourites | `/app/recipes` | FR5 |
| Recipe: servings, what's missing, "I cooked this" | `/app/recipes/:id` | FR2.4, FR5.4, FR6.1 |
| Impact: kg used and wasted, ₹, CO₂e | `/app/impact` | FR7 |
| Shopping list with "buy less" advice | `/app/shopping` | FR8 |
| Profile: diet, household, reminders, password | `/app/profile` | FR1.4, FR4.3 |
| Admin: shelf lives, recipes, stats | `/app/admin` | FR9 |

Recipes are ranked by `S = 0.6 · Match + 0.4 · Urgency`.

## Good to know

- Browsers only allow the camera on `localhost` or over HTTPS, so on a phone the site has to be deployed first.
  Typing the number under the barcode always works.
- Expiry reminders appear while the site is open. There is no background push yet.

## More

- `backend/README.md`: API, tests, PostgreSQL
- `CLAUDE.md`: project guide, core rules, conventions

React 18 · Vite · Tailwind CSS · Recharts · FastAPI · SQLAlchemy
