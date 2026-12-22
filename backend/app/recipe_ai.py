"""AI recipe generation (POST /recipes/generate).

With LLM_BASE_URL and LLM_MODEL set (see .env.example), recipes come from any OpenAI-compatible
provider. Every reply is checked: only ingredients the user has, the diet is respected, valid shape.
Without a provider, or if it fails, generate_mock() builds recipes from templates — a port of
src/lib/recipeAI.js — so the feature always works.
"""

import json
import logging
import re
from typing import Literal

import httpx
from pydantic import BaseModel, Field, ValidationError

from .config import get_settings
from .logic import LEFTOVER, days_left, diet_conflicts, urgency
from .models import Ingredient, InventoryItem

log = logging.getLogger(__name__)

PORTION = {"pieces": 2, "bunch": 0.5, "g": 150, "ml": 250, "cloves": 4}
BASES = ["cooked-rice", "poha", "rava", "rice", "noodles", "atta", "bread"]
PROTEINS = ["paneer", "egg", "chicken", "chana", "toor-dal"]
AROMATICS = ["onion", "tomato", "green-chilli", "ginger", "garlic", "curry-leaves"]


def _short(ings, iid):
    name = ings[iid].name if iid in ings else iid
    name = re.sub(r"\s*\(.*\)", "", name)
    return re.sub(r"^Leftover cooked ", "", name)


def _portion(item: InventoryItem, factor=1.0):
    p = PORTION.get(item.unit, 1) * factor
    return [item.ingredient_id, round(min(item.quantity, p), 2), item.unit]


def _cap(s):
    return s[:1].upper() + s[1:]


def generate_mock(inventory: list[InventoryItem], ings: dict[str, Ingredient], diet: list[str],
                  household: int = 2, variant: int = 0) -> list[dict]:
    best: dict[str, tuple[InventoryItem, float]] = {}
    for item in inventory:
        if item.ingredient_id == LEFTOVER or days_left(item.expiry_date) < 0 or item.quantity <= 0:
            continue
        if diet_conflicts([item.ingredient_id], diet):
            continue
        u = urgency(item)
        if item.ingredient_id not in best or u > best[item.ingredient_id][1]:
            best[item.ingredient_id] = (item, u)
    by_urgency = [x[0] for x in sorted(best.values(), key=lambda x: -x[1])]
    if not by_urgency:
        return []

    def has(iid):
        return best[iid][0] if iid in best else None

    def cat(item):
        return ings[item.ingredient_id].category if item.ingredient_id in ings else ""

    veg = [i for i in by_urgency if cat(i) == "Vegetable" and i.ingredient_id not in AROMATICS]
    rot = variant % len(veg) if veg else 0
    vegs = veg[rot:] + veg[:rot]
    aromatics = [x for x in (has(a) for a in AROMATICS) if x]
    serves = max(1, min(household, 6))
    f = serves / 2
    lo = lambda items: ", ".join(_short(ings, i.ingredient_id).lower() for i in items)  # noqa: E731
    out = []

    # 1. dry sabzi around the two most urgent vegetables
    if vegs:
        main = vegs[:2]
        names = [_short(ings, i.ingredient_id) for i in main]
        out.append(dict(
            key="sabzi_" + "_".join(i.ingredient_id for i in main),
            title=" & ".join(names) + " Sabzi", cuisine="Home-style", time=25, difficulty="Easy", serves=serves,
            ingredients=[_portion(i, f) for i in main] + [_portion(i, f / 2) for i in aromatics[:3]],
            steps=[
                "Heat oil and splutter mustard seeds and cumin.",
                f"Sauté the {lo(aromatics[:3])} until soft." if aromatics else "Add a pinch of turmeric and chilli powder.",
                f"Add the chopped {' and '.join(names).lower()} with salt and turmeric.",
                "Cover and cook on low heat, stirring now and then, until tender.",
                "Finish with garam masala and serve with rice or roti.",
            ],
            why=f"Uses up your {' and '.join(names).lower()} before they spoil.",
        ))

    # 2. one-pot dish on a grain or leftover base
    base = next((x for x in (has(b) for b in BASES) if x), None)
    if base:
        add = vegs[1:3] or vegs[:2]
        base_name = _short(ings, base.ingredient_id)
        title = (" ".join(_short(ings, i.ingredient_id) for i in add) + " " + _cap(base_name.lower())) if add else f"Masala {base_name}"
        out.append(dict(
            key=f"base_{base.ingredient_id}_" + "_".join(i.ingredient_id for i in add),
            title=title, cuisine="One-pot", time=20, difficulty="Easy", serves=serves,
            ingredients=[_portion(base, f * 2)] + [_portion(i, f) for i in add] + [_portion(i, f / 2) for i in aromatics[:2]],
            steps=[
                "Temper mustard seeds, cumin and curry leaves (if you have them) in oil.",
                f"Add the {' and '.join(_short(ings, i.ingredient_id).lower() for i in add)} and cook for 4–5 minutes." if add else "Add turmeric, chilli powder and salt.",
                f"Add the {base_name.lower()} and mix gently so it doesn't turn mushy.",
                "Cover for 2 minutes, then taste and adjust salt.",
            ],
            why=f"Turns your {base_name.lower()} into a full meal with what needs using.",
        ))

    # 3. protein dish, or a quick drink / raita
    protein = next((x for x in (has(p) for p in PROTEINS) if x), None)
    banana, milk, curd = has("banana"), has("milk"), has("curd")
    if protein:
        side = vegs[:1]
        p_name = _short(ings, protein.ingredient_id)
        side_name = _short(ings, side[0].ingredient_id) if side else ""
        out.append(dict(
            key=f"protein_{protein.ingredient_id}_" + "_".join(i.ingredient_id for i in side),
            title=f"{p_name} & {side_name} Masala" if side else f"Quick {p_name} Masala",
            cuisine="Home-style", time=30, difficulty="Medium", serves=serves,
            ingredients=[_portion(protein, f * 1.5)] + [_portion(i, f) for i in side] + [_portion(i, f / 2) for i in aromatics[:3]],
            steps=[
                "Heat oil, add cumin and let it sizzle.",
                f"Cook the {lo(aromatics[:3])} into a thick masala." if aromatics else "Add turmeric, chilli powder and garam masala with a splash of water.",
                f"Add the {side_name.lower()} and cook for 5 minutes." if side else "Simmer the masala for 3 minutes.",
                f"Add the {p_name.lower()} and cook until done.",
                "Garnish and serve hot.",
            ],
            why=f"A filling main that uses your {p_name.lower()}" + (f" and {side_name.lower()}." if side else "."),
        ))
    elif banana and milk:
        out.append(dict(
            key="smoothie_banana_milk", title="Banana Milk Smoothie", cuisine="Drink", time=5, difficulty="Easy", serves=serves,
            ingredients=[_portion(banana, f), _portion(milk, f)],
            steps=["Peel and slice the bananas.", "Blend with cold milk and a little sugar until smooth.", "Serve right away."],
            why="Ripe bananas and milk both go off fast — this uses them in five minutes.",
        ))
    elif curd and vegs:
        v = _short(ings, vegs[0].ingredient_id)
        out.append(dict(
            key=f"raita_{vegs[0].ingredient_id}", title=f"{v} Raita", cuisine="Side", time=10, difficulty="Easy", serves=serves,
            ingredients=[_portion(curd, f), _portion(vegs[0], f / 2)],
            steps=["Whisk the curd with salt and roasted cumin.", f"Grate or finely chop the {v.lower()} and fold it in.", "Chill and serve."],
            why="A quick side that saves curd and a vegetable together.",
        ))
    return out


# --- LLM ---------------------------------------------------------------------------

MEAT_WORDS = {"chicken", "mutton", "lamb", "beef", "pork", "fish", "prawn", "prawns", "shrimp", "meat", "bacon", "ham"}
SYSTEM = """You write simple home recipes for Indian kitchens that stop food being wasted.
Reply with JSON only, in exactly this shape:
{"recipes": [{"title": str, "cuisine": str, "time": minutes as int, "difficulty": "Easy"|"Medium"|"Hard",
"ingredients": [{"id": str, "quantity": number, "unit": str}], "steps": [str], "why": str}]}
Rules:
- Suggest 3 different recipes. Use the ingredients with the fewest days left first.
- Only use ingredient ids from the kitchen list, with the same unit, and never more than is there.
- You may also assume salt, oil, sugar, water, mustard seeds, cumin, turmeric, chilli powder and garam masala.
  Mention those in the steps but do not list them as ingredients. Never mention any other ingredient.
- Follow the diet strictly. 3 to 7 short steps. "why" is one short sentence on what the recipe saves from the bin."""


class LLMIngredient(BaseModel):
    id: str
    quantity: float = Field(gt=0)
    unit: str


class LLMRecipe(BaseModel):
    title: str = Field(min_length=3, max_length=120)
    cuisine: str = Field(default="Home-style", max_length=60)
    time: int = Field(ge=1, le=300)
    difficulty: Literal["Easy", "Medium", "Hard"] = "Easy"
    ingredients: list[LLMIngredient] = Field(min_length=1, max_length=20)
    steps: list[str] = Field(min_length=2, max_length=15)
    why: str = Field(default="", max_length=300)


def _kitchen(inventory, ings, diet) -> dict[str, dict]:
    """What the LLM may use: one entry per ingredient id, with the total in its main unit."""
    out: dict[str, dict] = {}
    for item in sorted(inventory, key=lambda i: i.expiry_date):
        iid = item.ingredient_id
        if iid == LEFTOVER or iid not in ings or days_left(item.expiry_date) < 0 or item.quantity <= 0:
            continue
        if diet_conflicts([iid], diet):
            continue
        if iid not in out:
            out[iid] = {"id": iid, "name": ings[iid].name, "quantity": item.quantity, "unit": item.unit,
                        "daysLeft": days_left(item.expiry_date)}
        elif out[iid]["unit"] == item.unit:
            out[iid]["quantity"] += item.quantity
    return out


def _breaks_diet(recipe: LLMRecipe, ings, diet) -> bool:
    """The ingredient list is already checked; this catches things only mentioned in the text."""
    words = " ".join(re.sub(r"[^a-z ]", " ", " ".join([recipe.title, *recipe.steps]).lower()).split())
    text = f" {words} "
    if {"vegetarian", "vegan", "jain"} & set(diet) and any(f" {w} " in text for w in MEAT_WORDS):
        return True
    mentioned = [i.id for i in ings.values()
                 if any(f" {n.lower()} " in text or f" {n.lower()}s " in text for n in [i.name, i.id.replace("-", " ")])]
    return bool(diet_conflicts(mentioned, diet))


def check_llm_reply(content: str, kitchen: dict[str, dict], ings, diet: list[str], serves: int) -> list[dict]:
    """Keep only recipes that use what the user really has and fit their diet."""
    content = re.sub(r"^```(?:json)?|```$", "", content.strip(), flags=re.M).strip()
    data = json.loads(content)
    rows = data.get("recipes") if isinstance(data, dict) else data
    out, seen = [], set()
    for raw in rows if isinstance(rows, list) else []:
        try:
            r = LLMRecipe.model_validate(raw)
        except ValidationError:
            continue
        used = {}
        for i in r.ingredients:
            have = kitchen.get(i.id)
            if not have or i.unit != have["unit"]:
                used = None  # made-up ingredient or unit → drop the whole recipe
                break
            used[i.id] = [i.id, round(min(i.quantity, have["quantity"]), 2), i.unit]
        key = "llm_" + re.sub(r"[^a-z0-9]+", "_", r.title.lower()).strip("_")
        if not used or key in seen or any(q <= 0 for _, q, _ in used.values()) or _breaks_diet(r, ings, diet):
            continue
        seen.add(key)
        # The kitchen is part of the key: same title, different ingredients = a different recipe
        key += ":" + json.dumps(sorted(used.values()))
        out.append(dict(key=key, title=r.title.strip(), cuisine=r.cuisine, time=r.time, difficulty=r.difficulty, serves=serves,
                        ingredients=list(used.values()), steps=[s.strip() for s in r.steps if s.strip()], why=r.why.strip()))
    return out[:3]


def generate_with_llm(inventory, ings, diet, household=2, variant=0) -> list[dict]:
    """Ask the configured OpenAI-compatible provider. Raises on network or format errors."""
    s = get_settings()
    kitchen = _kitchen(inventory, ings, diet)
    if not kitchen:
        return []
    serves = max(1, min(household, 6))
    ask = {"kitchen": list(kitchen.values()), "diet": diet or ["no restrictions"], "serves": serves}
    if variant:
        ask["note"] = f"The user asked for new ideas (round {variant + 1}). Suggest less obvious dishes."
    r = httpx.post(
        s.llm_base_url.rstrip("/") + "/chat/completions",
        headers={"Authorization": f"Bearer {s.llm_api_key}"} if s.llm_api_key else {},
        json={"model": s.llm_model, "temperature": 0.7, "response_format": {"type": "json_object"},
              "messages": [{"role": "system", "content": SYSTEM},
                           {"role": "user", "content": json.dumps(ask, ensure_ascii=False)}]},
        timeout=s.llm_timeout,
    )
    r.raise_for_status()
    return check_llm_reply(r.json()["choices"][0]["message"]["content"], kitchen, ings, diet, serves)


def generate_recipes(inventory, ings, diet, household=2, variant=0) -> tuple[list[dict], str]:
    """LLM if one is set up, otherwise (or if it fails) the built-in templates. Returns (recipes, source)."""
    s = get_settings()
    if s.llm_base_url and s.llm_model:
        try:
            drafts = generate_with_llm(inventory, ings, diet, household, variant)
            if drafts:
                return drafts, s.llm_model[:80]
            log.warning("LLM returned no usable recipes; using templates")
        except (httpx.HTTPError, ValueError, KeyError, IndexError, TypeError, AttributeError) as e:
            log.warning("LLM recipe generation failed (%s); using templates", type(e).__name__)
    return generate_mock(inventory, ings, diet, household, variant), "templates"
