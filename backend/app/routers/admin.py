"""Admin: stats, shelf-life table, recipe book (FR9)."""

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import ConsumptionLog, Ingredient, InventoryItem, Product, Recipe, RecipeIngredient, User, UserBarcode, new_id
from ..security import admin_user
from ..serializers import recipe_out

router = APIRouter(prefix="/admin", tags=["admin"], dependencies=[Depends(admin_user)])


class ShelfIn(BaseModel):
    room: int = Field(ge=0, le=3650)
    fridge: int = Field(ge=0, le=3650)
    freezer: int = Field(ge=0, le=3650)


class RecipeIn(BaseModel):
    title: str = Field(min_length=1, max_length=120)
    cuisine: str = ""
    diet: list[str] = []
    time: int = Field(default=20, ge=1, le=600)
    difficulty: str = "Easy"
    serves: int = Field(default=2, ge=1, le=20)
    ingredients: list[tuple[str, float, str]] = Field(min_length=1)
    steps: list[str] = []


@router.get("/stats")
def stats(db: Session = Depends(get_db)):
    def kg(action):
        return db.scalar(select(func.coalesce(func.sum(ConsumptionLog.quantity_kg), 0)).where(ConsumptionLog.action == action))

    return {
        "users": db.scalar(select(func.count()).select_from(User).where(User.role == "user")),
        "inventoryItems": db.scalar(select(func.count()).select_from(InventoryItem)),
        "recipes": db.scalar(select(func.count()).select_from(Recipe).where(Recipe.owner_id.is_(None))),
        "kgCooked": kg("cooked"),
        "kgWasted": kg("discarded"),
        "barcodes": db.scalar(select(func.count()).select_from(Product)) + db.scalar(select(func.count()).select_from(UserBarcode)),
    }


@router.put("/ingredients/{ingredient_id}/shelf")
def update_shelf(ingredient_id: str, body: ShelfIn, db: Session = Depends(get_db)):
    ing = db.get(Ingredient, ingredient_id)
    if not ing:
        raise HTTPException(404, "Unknown ingredient")
    ing.shelf_room, ing.shelf_fridge, ing.shelf_freezer = body.room, body.fridge, body.freezer
    db.commit()
    return {"ok": True}


@router.post("/recipes")
def add_recipe(body: RecipeIn, db: Session = Depends(get_db)):
    for iid, _, _ in body.ingredients:
        if not db.get(Ingredient, iid):
            raise HTTPException(422, f"Unknown ingredient: {iid}")
    r = Recipe(id="r_" + new_id(), title=body.title, cuisine=body.cuisine, diet=body.diet, time=body.time,
               difficulty=body.difficulty, serves=body.serves, steps=body.steps,
               ingredients=[RecipeIngredient(position=k, ingredient_id=a, quantity=q, unit=u)
                            for k, (a, q, u) in enumerate(body.ingredients)])
    db.add(r)
    db.commit()
    return recipe_out(r)


@router.delete("/recipes/{recipe_id}")
def delete_recipe(recipe_id: str, db: Session = Depends(get_db)):
    r = db.get(Recipe, recipe_id)
    if not r or r.owner_id is not None:
        raise HTTPException(404, "Recipe not found")
    db.delete(r)
    db.commit()
    return {"ok": True}
