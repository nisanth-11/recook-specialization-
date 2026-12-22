# ReCook backend

FastAPI + SQLAlchemy. Serves the API the React front end uses (`src/lib/httpApi.js`).
Uses a SQLite file (`recook.db`) by default, so there is nothing to install. PostgreSQL works too.

## Run
From the repo root: `npm run api`. Or from here:
```bash
uv sync
uv run python -m app.seed                    # tables + reference data + demo users (safe to repeat)
uv run uvicorn app.main:app --port 8000
```
API docs: http://localhost:8000/docs

`npm run api:reload` restarts on code changes. On Windows the reload can hang, so don't use it for a demo.

## Use PostgreSQL
Create a database, then set `DATABASE_URL` in `backend/.env` (see `.env.example`) and run the seed.

## Test
```bash
uv run pytest -q          # temporary SQLite database, never touches the network
```
Set `TEST_DATABASE_URL` to run the same tests on PostgreSQL.

## Notes
- Seed data comes from the front end: `npm run export-seed` (repo root) writes `app/seed_data.json`.
  Demo dates are shifted so they stay relative to today.
- `uv run python -m app.seed --reset` wipes the database and reloads it.
- Passwords are bcrypt-hashed (FR1.2); auth is a JWT bearer token (FR1.3).
- Barcodes: user's own codes → `products` table → Open Food Facts (results cached).
- AI recipes: `app/recipe_ai.py` calls the LLM set in `.env`, checks the reply, and falls back to templates.
- Change `JWT_SECRET`, and the demo and admin passwords, before putting this online.
- Tables are created with `create_all`; add Alembic migrations before real users depend on the data.
