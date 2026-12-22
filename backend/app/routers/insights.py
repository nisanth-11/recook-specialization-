"""Consumption logs (Impact page), buying advice and the shopping list (FR7, FR8)."""

from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from ..db import get_db
from ..logic import LEFTOVER, from_kg, ingredient_map
from ..models import ConsumptionLog, Ingredient, ShoppingItem, User
from ..security import current_user
from ..serializers import log_out, shopping_out

router = APIRouter()


class ShoppingAddIn(BaseModel):
    ingredientIds: list[str] = []
    name: str | None = Field(default=None, max_length=120)


class ShoppingPatch(BaseModel):
    done: bool | None = None
    name: str | None = Field(default=None, max_length=120)


@router.get("/logs", tags=["impact"])
def logs(user: User = Depends(current_user), db: Session = Depends(get_db)):
    """The Impact page is computed only from these logs."""
    rows = db.scalars(select(ConsumptionLog).where(ConsumptionLog.user_id == user.id).order_by(ConsumptionLog.at))
    return [log_out(l) for l in rows]


@router.get("/insights/buying", tags=["insights"])
def buying_advice(user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Last 4 weeks: usual amount used per week and share thrown away, per ingredient."""
    since = datetime.now(timezone.utc) - timedelta(days=28)
    ings = ingredient_map(db)
    per: dict[str, dict] = {}
    rows = db.scalars(select(ConsumptionLog).where(ConsumptionLog.user_id == user.id, ConsumptionLog.at >= since,
                                                   ConsumptionLog.ingredient_id != LEFTOVER))
    for l in rows:
        p = per.setdefault(l.ingredient_id, {"used": 0.0, "wasted": 0.0, "discards": 0})
        if l.action == "cooked":
            p["used"] += l.quantity_kg
        elif l.action == "discarded":
            p["wasted"] += l.quantity_kg
            p["discards"] += 1
    out = {}
    for iid, p in per.items():
        total = p["used"] + p["wasted"]
        if total <= 0 or iid not in ings:
            continue
        share = p["wasted"] / total
        out[iid] = {"ingredientId": iid, "usedPerWeek": from_kg(ings[iid], p["used"] / 4), "wasteShare": round(share, 2),
                    "discards": p["discards"], "buyLess": p["discards"] > 0 and share >= 0.25, "name": ings[iid].name}
    return out


def _list(db: Session, user: User):
    rows = db.scalars(select(ShoppingItem).where(ShoppingItem.user_id == user.id).order_by(ShoppingItem.created_at, ShoppingItem.id))
    return [shopping_out(s) for s in rows]


@router.get("/shopping", tags=["shopping"])
def shopping(user: User = Depends(current_user), db: Session = Depends(get_db)):
    return _list(db, user)


@router.post("/shopping", tags=["shopping"])
def add_shopping(body: ShoppingAddIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Add ingredients (skipping ones already on the open list) or one custom item by name."""
    open_ids = set(db.scalars(select(ShoppingItem.ingredient_id).where(ShoppingItem.user_id == user.id,
                                                                       ShoppingItem.done.is_(False))))
    for iid in body.ingredientIds:
        ing = db.get(Ingredient, iid)
        if ing and iid not in open_ids:
            db.add(ShoppingItem(user_id=user.id, ingredient_id=iid, name=ing.name))
            open_ids.add(iid)
    if body.name and body.name.strip():
        db.add(ShoppingItem(user_id=user.id, name=body.name.strip()))
    db.commit()
    return _list(db, user)


@router.patch("/shopping/{item_id}", tags=["shopping"])
def update_shopping(item_id: str, body: ShoppingPatch, user: User = Depends(current_user), db: Session = Depends(get_db)):
    s = db.get(ShoppingItem, item_id)
    if not s or s.user_id != user.id:
        raise HTTPException(404, "Item not found")
    if body.done is not None:
        s.done = body.done
    if body.name:
        s.name = body.name.strip()
    db.commit()
    return _list(db, user)


@router.delete("/shopping/done", tags=["shopping"])
def clear_done(user: User = Depends(current_user), db: Session = Depends(get_db)):
    db.execute(delete(ShoppingItem).where(ShoppingItem.user_id == user.id, ShoppingItem.done.is_(True)))
    db.commit()
    return _list(db, user)
