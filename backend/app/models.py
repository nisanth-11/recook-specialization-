"""Tables per SRS Section 8, plus favourites, shopping items, products (barcodes) and the AI cache."""

import uuid
from datetime import date, datetime, timezone

from sqlalchemy import JSON, Boolean, Date, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base, UTCDateTime


def new_id() -> str:
    return uuid.uuid4().hex[:12]


def now() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"
    id: Mapped[str] = mapped_column(String(40), primary_key=True, default=lambda: "u_" + new_id())
    name: Mapped[str] = mapped_column(String(120))
    email: Mapped[str] = mapped_column(String(254), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(100))
    role: Mapped[str] = mapped_column(String(10), default="user")
    prefs: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=now)


class Ingredient(Base):
    __tablename__ = "ingredients"
    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    name: Mapped[str] = mapped_column(String(80))
    aliases: Mapped[list] = mapped_column(JSON, default=list)
    category: Mapped[str] = mapped_column(String(30))
    emoji: Mapped[str] = mapped_column(String(16), default="")
    shelf_room: Mapped[int] = mapped_column(Integer)
    shelf_fridge: Mapped[int] = mapped_column(Integer)
    shelf_freezer: Mapped[int] = mapped_column(Integer)
    co2e: Mapped[float] = mapped_column(Float)  # kg CO2e per kg
    price: Mapped[float] = mapped_column(Float)  # ₹ per kg
    unit: Mapped[str] = mapped_column(String(20))
    g_per_unit: Mapped[float] = mapped_column(Float, default=100)

    def shelf(self) -> dict:
        return {"room": self.shelf_room, "fridge": self.shelf_fridge, "freezer": self.shelf_freezer}


class Recipe(Base):
    __tablename__ = "recipes"
    id: Mapped[str] = mapped_column(String(60), primary_key=True)
    title: Mapped[str] = mapped_column(String(120))
    cuisine: Mapped[str] = mapped_column(String(60), default="")
    diet: Mapped[list] = mapped_column(JSON, default=list)
    time: Mapped[int] = mapped_column(Integer, default=20)
    difficulty: Mapped[str] = mapped_column(String(20), default="Easy")
    serves: Mapped[int] = mapped_column(Integer, default=2)
    steps: Mapped[list] = mapped_column(JSON, default=list)
    ai: Mapped[bool] = mapped_column(Boolean, default=False)
    why: Mapped[str | None] = mapped_column(Text, nullable=True)
    # AI recipes belong to one user; book recipes have no owner
    owner_id: Mapped[str | None] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=now)
    ingredients: Mapped[list["RecipeIngredient"]] = relationship(
        cascade="all, delete-orphan", order_by="RecipeIngredient.position", lazy="selectin"
    )


class RecipeIngredient(Base):
    __tablename__ = "recipe_ingredients"
    recipe_id: Mapped[str] = mapped_column(ForeignKey("recipes.id", ondelete="CASCADE"), primary_key=True)
    position: Mapped[int] = mapped_column(Integer, primary_key=True)
    ingredient_id: Mapped[str] = mapped_column(ForeignKey("ingredients.id"))
    quantity: Mapped[float] = mapped_column(Float)
    unit: Mapped[str] = mapped_column(String(20))


class InventoryItem(Base):
    __tablename__ = "inventory"
    id: Mapped[str] = mapped_column(String(40), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    ingredient_id: Mapped[str] = mapped_column(ForeignKey("ingredients.id"))
    quantity: Mapped[float] = mapped_column(Float)
    unit: Mapped[str] = mapped_column(String(20))
    storage: Mapped[str] = mapped_column(String(10))
    purchase_date: Mapped[date] = mapped_column(Date)
    expiry_date: Mapped[date] = mapped_column(Date)
    source: Mapped[str] = mapped_column(String(20), default="manual")
    label: Mapped[str | None] = mapped_column(String(120), nullable=True)  # leftovers: "Sambar"
    recipe_id: Mapped[str | None] = mapped_column(String(60), nullable=True)  # leftovers: dish it came from


class ConsumptionLog(Base):
    __tablename__ = "consumption_log"
    id: Mapped[str] = mapped_column(String(40), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    ingredient_id: Mapped[str] = mapped_column(ForeignKey("ingredients.id"))
    label: Mapped[str | None] = mapped_column(String(120), nullable=True)
    quantity_kg: Mapped[float] = mapped_column(Float)
    action: Mapped[str] = mapped_column(String(12))  # cooked | discarded | eaten
    reason: Mapped[str | None] = mapped_column(String(20), nullable=True)
    recipe_id: Mapped[str | None] = mapped_column(String(60), nullable=True)
    at: Mapped[datetime] = mapped_column(UTCDateTime, default=now, index=True)


class Favourite(Base):
    __tablename__ = "favourites"
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    recipe_id: Mapped[str] = mapped_column(ForeignKey("recipes.id", ondelete="CASCADE"), primary_key=True)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=now)


class ShoppingItem(Base):
    __tablename__ = "shopping_items"
    id: Mapped[str] = mapped_column(String(40), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    ingredient_id: Mapped[str | None] = mapped_column(ForeignKey("ingredients.id"), nullable=True)
    name: Mapped[str] = mapped_column(String(120))
    done: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=now)


class Product(Base):
    """Barcode → product. Seeded samples plus products cached from Open Food Facts."""

    __tablename__ = "products"
    code: Mapped[str] = mapped_column(String(20), primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    brand: Mapped[str] = mapped_column(String(120), default="")
    ingredient_id: Mapped[str | None] = mapped_column(ForeignKey("ingredients.id"), nullable=True)
    pack_qty: Mapped[float | None] = mapped_column(Float, nullable=True)
    pack_unit: Mapped[str | None] = mapped_column(String(20), nullable=True)
    source: Mapped[str] = mapped_column(String(20), default="seed")  # seed | openfoodfacts


class UserBarcode(Base):
    """Barcodes a user identified by hand because no database knew them."""

    __tablename__ = "user_barcodes"
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    code: Mapped[str] = mapped_column(String(20), primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    brand: Mapped[str] = mapped_column(String(120), default="")
    ingredient_id: Mapped[str] = mapped_column(ForeignKey("ingredients.id"))
    pack_qty: Mapped[float] = mapped_column(Float)
    pack_unit: Mapped[str] = mapped_column(String(20))


class AiRecipeCache(Base):
    """Which kitchen state the user's current AI recipes were generated for."""

    __tablename__ = "ai_recipe_cache"
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    key: Mapped[str] = mapped_column(Text)
    variant: Mapped[int] = mapped_column(Integer, default=0)
    model: Mapped[str] = mapped_column(String(80), default="mock-llm")
    generated_at: Mapped[datetime] = mapped_column(UTCDateTime, default=now)
