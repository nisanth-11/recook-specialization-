"""Recipes, favourites, cooking, AI generation and server-side ranking (FR5, FR6.1)."""

import hashlib
import json
import threading
from collections import defaultdict
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import delete, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..db import get_db
from ..logic import days_left, ingredient_map, rank_recipes, take_from_stock, to_kg
from ..models import AiRecipeCache, ConsumptionLog, Favourite, InventoryItem, Recipe, RecipeIngredient, User
from ..recipe_ai import generate_recipes
from ..security import current_user
from ..serializers import recipe_out

router = APIRouter(tags=["recipes"])
_generating: dict[str, threading.Lock] = defaultdict(threading.Lock)  # one generation per user at a time


class GenerateIn(BaseModel):
    force: bool = False


def _visible(user: User):
    return or_(Recipe.owner_id.is_(None), Recipe.owner_id == user.id)


def _usable_inventory(db: Session, user: User) -> list[InventoryItem]:
    items = db.scalars(select(InventoryItem).where(InventoryItem.user_id == user.id, InventoryItem.quantity > 0))
    return [i for i in items if days_left(i.expiry_date) >= 0]


@router.get("/recipes")
def recipes(user: User = Depends(current_user), db: Session = Depends(get_db)):
    return [recipe_out(r) for r in db.scalars(select(Recipe).where(Recipe.owner_id.is_(None)).order_by(Recipe.created_at, Recipe.id))]


@router.get("/recipes/recommendations")
def recommendations(user: User = Depends(current_user), db: Session = Depends(get_db)):
    book = list(db.scalars(select(Recipe).where(Recipe.owner_id.is_(None))))
    ranked = rank_recipes(book, _usable_inventory(db, user), user.prefs.get("diet", []))
    return [{**recipe_out(x["recipe"]), **{k: v for k, v in x.items() if k != "recipe"}} for x in ranked]


@router.post("/recipes/generate")
def generate(body: GenerateIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    # Two tabs opening together must not both generate (and both pay for an LLM call)
    with _generating[user.id]:
        return _generate(body, user, db)


def _generate(body: GenerateIn, user: User, db: Session) -> dict:
    inv = _usable_inventory(db, user)
    diet, household = user.prefs.get("diet", []), user.prefs.get("householdSize", 2)
    key = json.dumps([sorted(f"{i.ingredient_id}{i.expiry_date}{i.quantity}" for i in inv), diet, household])
    cache = db.get(AiRecipeCache, user.id)

    def current():
        rows = db.scalars(select(Recipe).where(Recipe.owner_id == user.id, Recipe.ai.is_(True),
                                               Recipe.created_at >= cache.generated_at).order_by(Recipe.created_at, Recipe.id))
        return {"recipes": [recipe_out(r) for r in rows], "generatedAt": cache.generated_at.astimezone(timezone.utc).isoformat(), "model": cache.model}

    if cache and cache.key == key and not body.force:
        return current()

    variant = (cache.variant + 1) if (cache and body.force) else 0
    drafts, model = generate_recipes(inv, ingredient_map(db), diet, household, variant)
    favs = set(db.scalars(select(Favourite.recipe_id).where(Favourite.user_id == user.id)))
    # Drop old AI recipes unless the user saved them as favourites
    db.execute(delete(Recipe).where(Recipe.owner_id == user.id, Recipe.ai.is_(True), Recipe.id.not_in(favs or {""})))
    stamp = datetime.now(timezone.utc)
    for d in drafts:
        rid = "ai_" + hashlib.sha1(f"{user.id}:{d['key']}".encode()).hexdigest()[:12]
        existing = db.get(Recipe, rid)
        if existing:
            existing.created_at = stamp
            continue
        db.add(Recipe(id=rid, title=d["title"], cuisine=d["cuisine"], diet=[], time=d["time"], difficulty=d["difficulty"],
                      serves=d["serves"], steps=d["steps"], ai=True, why=d["why"], owner_id=user.id, created_at=stamp,
                      ingredients=[RecipeIngredient(position=k, ingredient_id=a, quantity=q, unit=u)
                                   for k, (a, q, u) in enumerate(d["ingredients"])]))
    if cache:
        cache.key, cache.variant, cache.generated_at, cache.model = key, variant, stamp, model
    else:
        cache = AiRecipeCache(user_id=user.id, key=key, variant=variant, generated_at=stamp, model=model)
        db.add(cache)
    try:
        db.commit()
    except IntegrityError:  # another server process got there first: use its recipes
        db.rollback()
        cache = db.get(AiRecipeCache, user.id)
    return current()


@router.get("/recipes/{recipe_id}")
def recipe(recipe_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    r = db.scalar(select(Recipe).where(Recipe.id == recipe_id, _visible(user)))
    if not r:
        raise HTTPException(404, "Recipe not found")
    return recipe_out(r)


@router.post("/recipes/{recipe_id}/cooked")
def cooked(recipe_id: str, servings_factor: float = Query(default=1, gt=0, le=10), user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Deduct the nearest-expiry stock first and write cooked logs (FR2.4, FR6.1)."""
    r = db.scalar(select(Recipe).where(Recipe.id == recipe_id, _visible(user)))
    if not r:
        raise HTTPException(404, "Recipe not found")
    ings = ingredient_map(db)
    used = []
    for ri in r.ingredients:
        remaining = ri.quantity * servings_factor
        stock = sorted((i for i in _usable_inventory(db, user) if i.ingredient_id == ri.ingredient_id),
                       key=lambda i: i.expiry_date)
        for item in stock:
            if remaining <= 1e-6:
                break
            take, remaining = take_from_stock(ings.get(ri.ingredient_id), item.quantity, item.unit, remaining, ri.unit)
            item.quantity = round(item.quantity - take, 3)
            used.append({"ingredientId": ri.ingredient_id, "quantity": round(take, 3), "unit": item.unit})
            db.add(ConsumptionLog(user_id=user.id, ingredient_id=ri.ingredient_id,
                                  quantity_kg=round(to_kg(ings.get(ri.ingredient_id), take, item.unit), 3),
                                  action="cooked", recipe_id=recipe_id))
            if item.quantity <= 0:
                db.delete(item)
    db.commit()
    return {"used": used}


@router.get("/favourites")
def favourites(user: User = Depends(current_user), db: Session = Depends(get_db)):
    return list(db.scalars(select(Favourite.recipe_id).where(Favourite.user_id == user.id).order_by(Favourite.created_at)))


@router.post("/favourites/{recipe_id}")
def add_favourite(recipe_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    if not db.scalar(select(Recipe.id).where(Recipe.id == recipe_id, _visible(user))):
        raise HTTPException(404, "Recipe not found")
    db.merge(Favourite(user_id=user.id, recipe_id=recipe_id))
    db.commit()
    return favourites(user, db)


@router.delete("/favourites/{recipe_id}")
def remove_favourite(recipe_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    db.execute(delete(Favourite).where(Favourite.user_id == user.id, Favourite.recipe_id == recipe_id))
    db.commit()
    return favourites(user, db)
