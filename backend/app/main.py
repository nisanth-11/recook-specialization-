from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import get_settings
from .routers import admin, auth, insights, kitchen, recipes

app = FastAPI(title="ReCook API", version="0.2.0",
              description="Food-waste reduction and recipe recommendation (BCA project, CHRIST University).")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in get_settings().cors_origins.split(",") if o.strip()],
    allow_methods=["*"],
    allow_headers=["*"],
)
for r in (auth, kitchen, recipes, insights, admin):
    app.include_router(r.router, prefix="/api")


@app.get("/api/health", tags=["health"])
def health():
    return {"ok": True}
