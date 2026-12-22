"""Core rules from SRS Section 4 — a port of src/lib/ranker.js. Keep the two in sync.

  expiry          = purchase date + shelf life for the storage type          (FR4.1)
  urgency(item)   = clip(1 - daysLeft / totalShelfLife, 0, 1)
  M(r)            = share of recipe ingredients in the inventory
  U(r)            = mean urgency of the inventory items recipe r uses
  S(r)            = ALPHA·M + (1-ALPHA)·U,  ALPHA = 0.6
"""

import re
from datetime import date, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import Ingredient, InventoryItem

ALPHA = 0.6
LEFTOVER = "leftover-dish"

MEAT = {"chicken"}
EGG = {"egg"}
DAIRY = {"milk", "curd", "paneer", "butter"}
ROOT = {"onion", "potato", "garlic", "ginger", "carrot"}


def today() -> date:
    return date.today()


def ingredient_map(db: Session) -> dict[str, Ingredient]:
    return {i.id: i for i in db.scalars(select(Ingredient))}


def estimate_expiry(ing: Ingredient | None, storage: str, purchase: date) -> date:
    days = ing.shelf().get(storage, 7) if ing else 7
    return purchase + timedelta(days=days)


def days_left(expiry: date) -> int:
    return (expiry - today()).days


def urgency(item: InventoryItem) -> float:
    total = max(1, (item.expiry_date - item.purchase_date).days)
    return min(1.0, max(0.0, 1 - days_left(item.expiry_date) / total))


def to_kg(ing: Ingredient | None, quantity: float, unit: str) -> float:
    if unit in ("g", "ml"):
        return quantity / 1000
    if unit in ("kg", "l"):
        return quantity
    return quantity * (ing.g_per_unit if ing else 100) / 1000


def take_from_stock(ing: Ingredient | None, have: float, have_unit: str, need: float, need_unit: str) -> tuple[float, float]:
    """Use stock for a recipe. Returns (amount taken in have_unit, amount still needed in need_unit)."""
    if have_unit == need_unit:
        take = min(have, need)
        return take, need - take
    have_kg, need_kg = to_kg(ing, have, have_unit), to_kg(ing, need, need_unit)
    if have_kg <= need_kg:
        return have, need * (1 - have_kg / need_kg)
    return have * need_kg / have_kg, 0


def from_kg(ing: Ingredient, kg: float) -> dict:
    """kg → a friendly amount in the ingredient's own unit (0.42 kg tomato → 4 pieces)."""
    unit = ing.unit
    if unit in ("g", "ml"):
        return {"quantity": max(50, round(kg * 1000 / 50) * 50), "unit": unit}
    n = kg * 1000 / (ing.g_per_unit or 100)
    if unit == "bunch":
        return {"quantity": max(0.5, round(n * 2) / 2), "unit": unit}
    return {"quantity": max(1, round(n)), "unit": unit}


def diet_conflicts(ingredient_ids: list[str], prefs: list[str]) -> list[str]:
    ids = set(ingredient_ids)
    reasons = []
    if {"vegetarian", "vegan", "jain"} & set(prefs) and ids & MEAT:
        reasons.append("meat")
    if {"egg-free", "vegan", "jain"} & set(prefs) and ids & EGG:
        reasons.append("egg")
    if "vegan" in prefs and ids & DAIRY:
        reasons.append("dairy")
    if "jain" in prefs and ids & ROOT:
        reasons.append("root vegetables")
    return reasons


def _norm(s: str) -> str:
    s = re.sub(r"[^a-z\s]", "", s.lower().strip())
    return re.sub(r"\s+", " ", s)


def _singular(s: str) -> str:
    s = re.sub(r"ies$", "y", s)
    s = re.sub(r"oes$", "o", s)
    return re.sub(r"s$", "", s)


def resolve_ingredient(text: str, ingredients: list[Ingredient]) -> Ingredient | None:
    """Name / regional alias → ingredient ("thakkali" → tomato). Stand-in for embedding matching."""
    q = _singular(_norm(text))
    if not q:
        return None
    best = None
    for ing in ingredients:
        names = [_singular(_norm(n)) for n in [ing.name, *ing.aliases]]
        if q in names:
            return ing
        if best is None and any(n.startswith(q) or q.startswith(n) for n in names):
            best = ing
    return best


def rank_recipes(recipes, inventory: list[InventoryItem], prefs: list[str], alpha: float = ALPHA) -> list[dict]:
    """Returns [{recipe, match, urgency, score, have, missing, rescues}] best first (FR5)."""
    best: dict[str, tuple[InventoryItem, float]] = {}
    for item in inventory:
        if days_left(item.expiry_date) < 0 or item.quantity <= 0:
            continue  # FR6.3: past-date items are not used for ranking
        u = urgency(item)
        if item.ingredient_id not in best or u > best[item.ingredient_id][1]:
            best[item.ingredient_id] = (item, u)

    out = []
    for r in recipes:
        ids = [ri.ingredient_id for ri in r.ingredients]
        if not ids or diet_conflicts(ids, prefs):
            continue
        have = [i for i in ids if i in best]
        if not have:
            continue
        missing = [i for i in ids if i not in best]
        m = len(have) / len(ids)
        u = sum(best[i][1] for i in have) / len(have)
        rescues = sorted(
            ({"id": i, "left": days_left(best[i][0].expiry_date)} for i in have if days_left(best[i][0].expiry_date) <= 3),
            key=lambda x: x["left"],
        )
        out.append({"recipe": r, "match": m, "urgency": u, "score": alpha * m + (1 - alpha) * u,
                    "have": have, "missing": missing, "rescues": rescues})
    out.sort(key=lambda x: -x["score"])
    return out
