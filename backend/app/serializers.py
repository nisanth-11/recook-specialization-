"""ORM rows → the exact JSON shapes the front end already uses (camelCase)."""

from datetime import timezone

from .models import ConsumptionLog, Ingredient, InventoryItem, Recipe, ShoppingItem, User


def user_out(u: User) -> dict:
    return {"id": u.id, "name": u.name, "email": u.email, "role": u.role, "prefs": u.prefs}


def ingredient_out(i: Ingredient) -> dict:
    return {"id": i.id, "name": i.name, "aliases": i.aliases, "category": i.category, "emoji": i.emoji,
            "shelf": i.shelf(), "co2e": i.co2e, "price": i.price, "unit": i.unit, "gPerUnit": i.g_per_unit}


def num(x: float):
    return int(x) if float(x).is_integer() else round(x, 3)


def recipe_out(r: Recipe) -> dict:
    out = {"id": r.id, "title": r.title, "cuisine": r.cuisine, "diet": r.diet, "time": r.time,
           "difficulty": r.difficulty, "serves": r.serves,
           "ingredients": [[ri.ingredient_id, num(ri.quantity), ri.unit] for ri in r.ingredients],
           "steps": r.steps}
    if r.ai:
        out.update(ai=True, why=r.why)
    return out


def item_out(i: InventoryItem, ings: dict[str, Ingredient]) -> dict:
    ing = ings.get(i.ingredient_id)
    return {"id": i.id, "userId": i.user_id, "ingredientId": i.ingredient_id, "quantity": num(i.quantity),
            "unit": i.unit, "storage": i.storage, "purchaseDate": i.purchase_date.isoformat(),
            "expiryDate": i.expiry_date.isoformat(), "source": i.source, "label": i.label, "recipeId": i.recipe_id,
            "name": i.label or (ing.name if ing else i.ingredient_id),
            "emoji": ing.emoji if ing else "", "category": ing.category if ing else ""}


def log_out(l: ConsumptionLog) -> dict:
    return {"id": l.id, "userId": l.user_id, "ingredientId": l.ingredient_id, "label": l.label,
            "quantityKg": l.quantity_kg, "action": l.action, "reason": l.reason, "recipeId": l.recipe_id,
            "at": l.at.astimezone(timezone.utc).isoformat()}


def shopping_out(s: ShoppingItem) -> dict:
    return {"id": s.id, "ingredientId": s.ingredient_id, "name": s.name, "done": s.done}
