"""Ingredients, inventory, leftovers and barcodes (FR2, FR3, FR4, FR6)."""

from datetime import date
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import barcodes
from ..db import get_db
from ..logic import LEFTOVER, days_left, estimate_expiry, ingredient_map, to_kg, today
from ..models import ConsumptionLog, Ingredient, InventoryItem, Product, User, UserBarcode
from ..security import current_user
from ..serializers import ingredient_out, item_out

router = APIRouter()
Storage = Literal["room", "fridge", "freezer"]


class ItemIn(BaseModel):
    ingredientId: str
    quantity: float = Field(gt=0)
    unit: str | None = None
    storage: Storage = "fridge"
    purchaseDate: date | None = None
    expiryDate: date | None = None
    source: str = "manual"


class ItemPatch(BaseModel):
    ingredientId: str | None = None
    quantity: float | None = Field(default=None, ge=0)
    unit: str | None = None
    storage: Storage | None = None
    purchaseDate: date | None = None
    expiryDate: date | None = None


class DiscardIn(BaseModel):
    reason: Literal["expired", "spoiled", "leftover"]


class LeftoverIn(BaseModel):
    label: str = Field(max_length=120)
    portions: float = Field(gt=0, le=50)
    storage: Storage = "fridge"
    recipeId: str | None = None


class EatIn(BaseModel):
    portions: float = Field(default=1, gt=0)


class BarcodeIn(BaseModel):
    code: str
    product: dict


def _own_item(db: Session, user: User, item_id: str) -> InventoryItem:
    item = db.get(InventoryItem, item_id)
    if not item or item.user_id != user.id:
        raise HTTPException(404, "Item not found")
    return item


@router.get("/ingredients", tags=["ingredients"])
def ingredients(db: Session = Depends(get_db)):
    return [ingredient_out(i) for i in db.scalars(select(Ingredient).order_by(Ingredient.name))]


@router.get("/ingredients/{ingredient_id}/expiry", tags=["ingredients"])
def expiry(ingredient_id: str, storage: Storage = "fridge", purchase_date: date | None = None, db: Session = Depends(get_db)):
    ing = db.get(Ingredient, ingredient_id)
    if not ing:
        raise HTTPException(404, "Unknown ingredient")
    return {"expiryDate": estimate_expiry(ing, storage, purchase_date or today()).isoformat()}


@router.get("/inventory", tags=["inventory"])
def inventory(user: User = Depends(current_user), db: Session = Depends(get_db)):
    ings = ingredient_map(db)
    items = db.scalars(select(InventoryItem).where(InventoryItem.user_id == user.id).order_by(InventoryItem.expiry_date))
    return [item_out(i, ings) for i in items]


@router.post("/inventory", tags=["inventory"])
def add_items(body: list[ItemIn], user: User = Depends(current_user), db: Session = Depends(get_db)):
    ings = ingredient_map(db)
    created = []
    for it in body:
        ing = ings.get(it.ingredientId)
        if not ing:
            raise HTTPException(422, f"Unknown ingredient: {it.ingredientId}")
        purchase = it.purchaseDate or today()
        item = InventoryItem(user_id=user.id, ingredient_id=ing.id, quantity=it.quantity, unit=it.unit or ing.unit,
                             storage=it.storage, purchase_date=purchase,
                             expiry_date=it.expiryDate or estimate_expiry(ing, it.storage, purchase),  # FR4.1 / FR4.2
                             source=it.source)
        db.add(item)
        created.append(item)
    db.commit()
    return [item_out(i, ings) for i in created]


@router.patch("/inventory/{item_id}", tags=["inventory"])
def update_item(item_id: str, body: ItemPatch, user: User = Depends(current_user), db: Session = Depends(get_db)):
    item = _own_item(db, user, item_id)
    ings = ingredient_map(db)
    patch = body.model_dump(exclude_none=True)
    if "ingredientId" in patch and patch["ingredientId"] not in ings:
        raise HTTPException(422, "Unknown ingredient")
    for k, attr in {"ingredientId": "ingredient_id", "quantity": "quantity", "unit": "unit", "storage": "storage",
                    "purchaseDate": "purchase_date", "expiryDate": "expiry_date"}.items():
        if k in patch:
            setattr(item, attr, patch[k])
    db.commit()
    return item_out(item, ings)


@router.delete("/inventory/{item_id}", tags=["inventory"])
def delete_item(item_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Removed by mistake — not counted as waste."""
    db.delete(_own_item(db, user, item_id))
    db.commit()
    return {"ok": True}


@router.post("/inventory/{item_id}/discard", tags=["inventory"])
def discard_item(item_id: str, body: DiscardIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    item = _own_item(db, user, item_id)
    ing = db.get(Ingredient, item.ingredient_id)
    db.add(ConsumptionLog(user_id=user.id, ingredient_id=item.ingredient_id, label=item.label,
                          quantity_kg=round(to_kg(ing, item.quantity, item.unit), 3), action="discarded", reason=body.reason))
    db.delete(item)
    db.commit()
    return {"ok": True}


@router.post("/leftovers", tags=["leftovers"])
def add_leftover(body: LeftoverIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    ings = ingredient_map(db)
    item = InventoryItem(user_id=user.id, ingredient_id=LEFTOVER, quantity=body.portions, unit="portions",
                         storage=body.storage, purchase_date=today(),
                         expiry_date=estimate_expiry(ings[LEFTOVER], body.storage, today()),
                         source="leftover", label=body.label.strip() or "Leftovers", recipe_id=body.recipeId)
    db.add(item)
    db.commit()
    return item_out(item, ings)


@router.post("/leftovers/{item_id}/eaten", tags=["leftovers"])
def eat_leftover(item_id: str, body: EatIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Not logged as cooked again — its ingredients were counted when the dish was cooked."""
    item = _own_item(db, user, item_id)
    if item.ingredient_id != LEFTOVER:
        raise HTTPException(400, "Not a leftover")
    item.quantity = round(item.quantity - body.portions, 2)
    db.add(ConsumptionLog(user_id=user.id, ingredient_id=LEFTOVER, label=item.label, quantity_kg=0, action="eaten",
                          recipe_id=item.recipe_id))
    if item.quantity <= 0:
        db.delete(item)
    db.commit()
    return {"ok": True}


@router.get("/products/barcode/{code}", tags=["barcodes"])
def lookup_barcode(code: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    clean = barcodes.clean_code(code)
    if not 8 <= len(clean) <= 14:
        raise HTTPException(422, "Barcodes are usually 8 to 13 digits")
    return barcodes.lookup(db, user.id, clean, list(db.scalars(select(Ingredient))))


@router.post("/products/barcode", tags=["barcodes"])
def save_barcode(body: BarcodeIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Remember a code the database didn't know (or knew without an ingredient)."""
    code = barcodes.clean_code(body.code)
    p = body.product
    ing = db.get(Ingredient, p.get("ingredientId") or "")
    if not ing or not code:
        raise HTTPException(422, "Need a barcode and a known ingredient")
    pack = p.get("pack") or [1, ing.unit]
    db.merge(UserBarcode(user_id=user.id, code=code, name=(p.get("name") or ing.name)[:200], brand=(p.get("brand") or "")[:120],
                         ingredient_id=ing.id, pack_qty=float(pack[0]), pack_unit=str(pack[1])))
    db.commit()
    return {"ok": True}
