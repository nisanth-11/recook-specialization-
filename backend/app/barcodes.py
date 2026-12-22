"""Barcode lookup (FR3): the user's own codes → products table → Open Food Facts.

Products found on Open Food Facts are cached in `products`, with the closest ingredient from
our master table. If no ingredient matches, ingredientId is null and the user picks one.
"""

import logging
import re

import httpx
from sqlalchemy.orm import Session

from .config import get_settings
from .logic import _norm, _singular
from .models import Ingredient, Product, UserBarcode

log = logging.getLogger(__name__)
USER_AGENT = "ReCook/0.1 (BCA student project; food-waste app)"


def clean_code(code: str) -> str:
    return re.sub(r"\D", "", str(code))


def product_out(name, brand, ingredient_id, qty, unit) -> dict:
    return {"name": name, "brand": brand or "", "ingredientId": ingredient_id,
            "pack": [qty, unit] if qty is not None and unit else None}


def match_ingredient(texts: list[str], ingredients: list[Ingredient]) -> Ingredient | None:
    """Whole-word match of ingredient names/aliases in product text. Longer names win."""
    names = []
    for ing in ingredients:
        if ing.id == "leftover-dish":
            continue
        for n in [ing.name, *ing.aliases]:
            n = _singular(_norm(n))
            if len(n) >= 3:
                names.append((n, ing))
    names.sort(key=lambda x: -len(x[0]))
    for text in texts:
        words = " " + " ".join(_singular(w) for w in _norm(text).split()) + " "
        for n, ing in names:
            if f" {n} " in words:
                return ing
    return None


def fetch_open_food_facts(code: str) -> dict | None:
    s = get_settings()
    if not s.openfoodfacts_enabled:
        return None
    try:
        r = httpx.get(
            f"{s.openfoodfacts_url}/{code}",
            params={"fields": "product_name,product_name_en,brands,categories_tags,product_quantity,product_quantity_unit"},
            headers={"User-Agent": USER_AGENT},
            timeout=5,
        )
        if r.status_code != 200:
            return None
        data = r.json()
        return data.get("product") if data.get("status") == 1 else None
    except (httpx.HTTPError, ValueError) as e:
        log.warning("Open Food Facts lookup failed for %s: %s", code, e)
        return None


def lookup(db: Session, user_id: str, code: str, ingredients: list[Ingredient]) -> dict:
    code = clean_code(code)
    mine = db.get(UserBarcode, (user_id, code))
    if mine:
        return {"found": True, "code": code, "source": "you",
                "product": product_out(mine.name, mine.brand, mine.ingredient_id, mine.pack_qty, mine.pack_unit)}

    p = db.get(Product, code)
    if not p:
        off = fetch_open_food_facts(code) or {}
        name = (off.get("product_name_en") or off.get("product_name") or "").strip()
        if name:  # some entries are blank; those count as not found, so the user can name them
            brand = (off.get("brands") or "").split(",")[0].strip()
            cats = [c.split(":", 1)[-1].replace("-", " ") for c in reversed(off.get("categories_tags") or [])]
            ing = match_ingredient([name, *cats], ingredients)
            qty, unit = off.get("product_quantity"), (off.get("product_quantity_unit") or "").lower()
            try:
                qty = float(qty) if qty is not None else None
            except (TypeError, ValueError):
                qty = None
            if ing and ing.unit in ("g", "ml") and unit in ("g", "ml") and qty:
                pack_qty, pack_unit = qty, ing.unit
            elif ing and ing.unit not in ("g", "ml"):
                pack_qty, pack_unit = 1, ing.unit
            else:  # weight unknown: the user fills it in
                pack_qty, pack_unit = None, None
            p = Product(code=code, name=name[:200], brand=brand[:120], ingredient_id=ing.id if ing else None,
                        pack_qty=pack_qty, pack_unit=pack_unit, source="openfoodfacts")
            db.add(p)
            db.commit()
    if not p:
        return {"found": False, "code": code}
    return {"found": True, "code": code, "source": "database",
            "product": product_out(p.name, p.brand, p.ingredient_id, p.pack_qty, p.pack_unit)}
