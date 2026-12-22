"""Create tables and load seed data exported from the front end (npm run export-seed).

  uv run python -m app.seed           create tables, load reference data, add demo users if none
  uv run python -m app.seed --reset   drop everything and start fresh
"""

import json
import sys
from datetime import date, datetime, timedelta
from pathlib import Path

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from .db import Base, SessionLocal, engine
from .models import (ConsumptionLog, Favourite, Ingredient, InventoryItem, Product, Recipe, RecipeIngredient,
                     ShoppingItem, User)
from .security import hash_password

SEED = json.loads((Path(__file__).parent / "seed_data.json").read_text(encoding="utf-8"))
DEMO_EMAIL = "demo@recook.app"


def _shift() -> timedelta:
    """Demo dates were exported on a given day; move them so they're relative to today."""
    return date.today() - date.fromisoformat(SEED["exportedOn"])


def load_reference(db: Session) -> None:
    for i in SEED["ingredients"]:
        if db.get(Ingredient, i["id"]):
            continue  # keep shelf lives an admin has edited (use --reset to start over)
        db.merge(Ingredient(id=i["id"], name=i["name"], aliases=i["aliases"], category=i["category"], emoji=i["emoji"],
                            shelf_room=i["shelf"]["room"], shelf_fridge=i["shelf"]["fridge"], shelf_freezer=i["shelf"]["freezer"],
                            co2e=i["co2e"], price=i["price"], unit=i["unit"], g_per_unit=i.get("gPerUnit", 100)))
    db.flush()
    # Only into an empty recipe book, so recipes an admin deleted don't come back
    book_is_empty = not db.scalar(select(Recipe.id).where(Recipe.owner_id.is_(None)).limit(1))
    for r in SEED["recipes"] if book_is_empty else []:
        db.add(Recipe(id=r["id"], title=r["title"], cuisine=r["cuisine"], diet=r["diet"], time=r["time"],
                      difficulty=r["difficulty"], serves=r["serves"], steps=r["steps"],
                      ingredients=[RecipeIngredient(position=k, ingredient_id=a, quantity=q, unit=u)
                                   for k, (a, q, u) in enumerate(r["ingredients"])]))
    for code, p in SEED["products"].items():
        db.merge(Product(code=code, name=p["name"], brand=p["brand"], ingredient_id=p["ingredientId"],
                         pack_qty=p["pack"][0], pack_unit=p["pack"][1], source="seed"))
    db.commit()


def _user_rows(db: Session, user_id: str) -> None:
    shift = _shift()
    d = SEED["demo"]
    for i in (x for x in d["inventory"] if x["userId"] == user_id):
        db.add(InventoryItem(id=i["id"] + user_id[-4:], user_id=user_id, ingredient_id=i["ingredientId"], quantity=i["quantity"],
                             unit=i["unit"], storage=i["storage"], source=i["source"], label=i.get("label"),
                             recipe_id=i.get("recipeId"),
                             purchase_date=date.fromisoformat(i["purchaseDate"]) + shift,
                             expiry_date=date.fromisoformat(i["expiryDate"]) + shift))
    for l in (x for x in d["logs"] if x["userId"] == user_id):
        db.add(ConsumptionLog(user_id=user_id, ingredient_id=l["ingredientId"], label=l.get("label"),
                              quantity_kg=l["quantityKg"], action=l["action"], reason=l["reason"], recipe_id=l["recipeId"],
                              at=datetime.fromisoformat(l["at"].replace("Z", "+00:00")) + shift))
    for rid in d["favourites"].get(user_id, []):
        db.add(Favourite(user_id=user_id, recipe_id=rid))
    for s in d["shopping"].get(user_id, []):
        db.add(ShoppingItem(user_id=user_id, ingredient_id=s["ingredientId"], name=s["name"], done=s["done"]))


def load_demo(db: Session) -> None:
    hashes: dict[str, str] = {}  # demo accounts share passwords — hash each one once
    for u in SEED["demo"]["users"]:
        pw = hashes.setdefault(u["password"], hash_password(u["password"]))
        db.add(User(id=u["id"], name=u["name"], email=u["email"], password_hash=pw,
                    role=u["role"], prefs=u["prefs"]))
    db.flush()
    for u in SEED["demo"]["users"]:
        _user_rows(db, u["id"])
    db.commit()


def reset_user_data(db: Session, user: User) -> None:
    """Profile → "Reset demo data" for the demo account: wipe its rows and reload them."""
    for model in (InventoryItem, ConsumptionLog, Favourite, ShoppingItem):
        db.execute(delete(model).where(model.user_id == user.id))
    db.execute(delete(Recipe).where(Recipe.owner_id == user.id))
    seed_user = next((u for u in SEED["demo"]["users"] if u["email"] == user.email), None)
    if seed_user:
        user.prefs = seed_user["prefs"]
        db.flush()
        _user_rows(db, user.id)
    db.commit()


def main(reset: bool = False) -> None:
    if reset:
        Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        load_reference(db)
        if not db.scalar(select(User).limit(1)):
            load_demo(db)
            print(f"Loaded {len(SEED['demo']['users'])} demo users")
    print("Database ready")


if __name__ == "__main__":
    main(reset="--reset" in sys.argv)
