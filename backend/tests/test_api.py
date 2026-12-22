import json
from datetime import date, datetime, timedelta, timezone

import httpx
import pytest
from conftest import login

from app import barcodes, recipe_ai, seed
from app.config import get_settings


def iso(n=0):
    return (date.today() + timedelta(days=n)).isoformat()


# --- Auth (FR1) -----------------------------------------------------------------
def test_login_and_me(client, demo):
    me = client.get("/api/auth/me", headers=demo).json()
    assert me["email"] == "demo@recook.app" and me["role"] == "user" and "password" not in me


def test_wrong_password_and_no_token(client):
    assert client.post("/api/auth/login", json={"email": "demo@recook.app", "password": "nope"}).status_code == 401
    assert client.get("/api/inventory").status_code == 401


def test_register_rules(client):
    assert client.post("/api/auth/register", json={"name": "A", "email": "a@b.co", "password": "123"}).status_code == 422
    assert client.post("/api/auth/register", json={"name": "A", "email": "demo@recook.app", "password": "123456"}).status_code == 409


def test_passwords_are_hashed(client):
    from app.db import SessionLocal
    from app.models import User
    with SessionLocal() as db:
        u = db.query(User).filter_by(email="demo@recook.app").one()
        assert u.password_hash.startswith("$2") and "demo123" not in u.password_hash


# --- Inventory (FR2, FR4, FR6) ---------------------------------------------------
def test_add_item_estimates_expiry(client, fresh):
    r = client.post("/api/inventory", headers=fresh, json=[{"ingredientId": "tomato", "quantity": 3, "storage": "room", "purchaseDate": iso()}])
    item = r.json()[0]
    assert item["expiryDate"] == iso(5) and item["unit"] == "pieces" and item["name"] == "Tomato"  # room shelf = 5 days


def test_user_override_expiry(client, fresh):
    r = client.post("/api/inventory", headers=fresh, json=[{"ingredientId": "milk", "quantity": 500, "expiryDate": iso(9)}])
    assert r.json()[0]["expiryDate"] == iso(9)


def test_users_cannot_touch_each_others_items(client, demo, fresh):
    demo_item = client.get("/api/inventory", headers=demo).json()[0]
    assert client.patch(f"/api/inventory/{demo_item['id']}", headers=fresh, json={"quantity": 0}).status_code == 404
    assert client.delete(f"/api/inventory/{demo_item['id']}", headers=fresh).status_code == 404
    assert client.get("/api/inventory", headers=fresh).json() == []


def test_discard_writes_waste_log(client, fresh):
    item = client.post("/api/inventory", headers=fresh, json=[{"ingredientId": "paneer", "quantity": 200, "unit": "g"}]).json()[0]
    assert client.post(f"/api/inventory/{item['id']}/discard", headers=fresh, json={"reason": "spoiled"}).status_code == 200
    logs = client.get("/api/logs", headers=fresh).json()
    assert logs[-1]["action"] == "discarded" and logs[-1]["quantityKg"] == 0.2 and logs[-1]["reason"] == "spoiled"
    assert client.get("/api/inventory", headers=fresh).json() == []


def test_delete_is_not_waste(client, fresh):
    item = client.post("/api/inventory", headers=fresh, json=[{"ingredientId": "onion", "quantity": 2}]).json()[0]
    client.delete(f"/api/inventory/{item['id']}", headers=fresh)
    assert client.get("/api/logs", headers=fresh).json() == []


# --- Cooking (FR2.4, FR6.1) ------------------------------------------------------
def test_cooking_uses_nearest_expiry_first(client, fresh):
    client.post("/api/inventory", headers=fresh, json=[
        {"ingredientId": "tomato", "quantity": 2, "storage": "room", "purchaseDate": iso(-4)},  # expires tomorrow
        {"ingredientId": "tomato", "quantity": 5, "storage": "room", "purchaseDate": iso()},
    ])
    r = client.post("/api/recipes/r1/cooked", headers=fresh)  # Tomato Rice needs 3 tomatoes
    assert r.status_code == 200
    left = [i for i in client.get("/api/inventory", headers=fresh).json() if i["ingredientId"] == "tomato"]
    assert [(i["quantity"], i["expiryDate"]) for i in left] == [(4, iso(5))]
    cooked = [l for l in client.get("/api/logs", headers=fresh).json() if l["action"] == "cooked"]
    assert round(sum(l["quantityKg"] for l in cooked), 3) == 0.3


# --- Ranking (FR5) ---------------------------------------------------------------
def test_recommendations_formula_and_diet_filter(client, fresh):
    client.post("/api/inventory", headers=fresh, json=[{"ingredientId": "egg", "quantity": 6}, {"ingredientId": "onion", "quantity": 2}])
    recs = client.get("/api/recipes/recommendations", headers=fresh).json()
    egg = next(r for r in recs if r["id"] == "r6")
    assert abs(egg["score"] - (0.6 * egg["match"] + 0.4 * egg["urgency"])) < 1e-9
    client.patch("/api/users/me/preferences", headers=fresh, json={"diet": ["egg-free"]})
    assert "r6" not in [r["id"] for r in client.get("/api/recipes/recommendations", headers=fresh).json()]


def test_expired_items_not_used_for_ranking(client, fresh):
    client.post("/api/inventory", headers=fresh, json=[{"ingredientId": "paneer", "quantity": 200, "unit": "g", "expiryDate": iso(-1), "purchaseDate": iso(-5)}])
    assert client.get("/api/recipes/recommendations", headers=fresh).json() == []


# --- AI recipes --------------------------------------------------------------------
def test_generate_is_cached_until_kitchen_changes(client, demo):
    a = client.post("/api/recipes/generate", headers=demo, json={}).json()
    assert a["recipes"] and all(r["ai"] for r in a["recipes"])
    b = client.post("/api/recipes/generate", headers=demo, json={}).json()
    assert b["generatedAt"] == a["generatedAt"]
    rid = a["recipes"][0]["id"]
    assert client.get(f"/api/recipes/{rid}", headers=demo).status_code == 200
    assert client.post(f"/api/recipes/{rid}/cooked", headers=demo).status_code == 200
    c = client.post("/api/recipes/generate", headers=demo, json={}).json()
    assert c["generatedAt"] != a["generatedAt"]  # kitchen changed → regenerated


def test_ai_recipes_are_private_and_favourites_survive(client, demo, fresh):
    rid = client.post("/api/recipes/generate", headers=demo, json={}).json()["recipes"][0]["id"]
    assert client.get(f"/api/recipes/{rid}", headers=fresh).status_code == 404
    client.post(f"/api/favourites/{rid}", headers=demo)
    client.post("/api/recipes/generate", headers=demo, json={"force": True})
    assert client.get(f"/api/recipes/{rid}", headers=demo).status_code == 200
    assert rid in client.get("/api/favourites", headers=demo).json()


def test_generated_recipes_respect_diet(client, fresh):
    client.patch("/api/users/me/preferences", headers=fresh, json={"diet": ["vegan", "jain"]})
    client.post("/api/inventory", headers=fresh, json=[{"ingredientId": i, "quantity": 2} for i in ["paneer", "onion", "spinach", "capsicum", "cooked-rice"]])
    used = {ing[0] for r in client.post("/api/recipes/generate", headers=fresh, json={}).json()["recipes"] for ing in r["ingredients"]}
    assert used and not used & {"paneer", "onion"}


# --- Leftovers ---------------------------------------------------------------------
def test_leftover_loop(client, fresh):
    lo = client.post("/api/leftovers", headers=fresh, json={"label": "Sambar", "portions": 2}).json()
    assert lo["name"] == "Sambar" and lo["unit"] == "portions" and lo["expiryDate"] == iso(2)
    client.post(f"/api/leftovers/{lo['id']}/eaten", headers=fresh, json={"portions": 2})
    assert client.get("/api/inventory", headers=fresh).json() == []
    assert client.get("/api/logs", headers=fresh).json()[-1]["action"] == "eaten"


# --- Barcodes (FR3) ----------------------------------------------------------------
def test_barcode_sample_unknown_and_remembered(client, fresh):
    r = client.get("/api/products/barcode/8900000000017", headers=fresh).json()
    assert r["found"] and r["product"]["ingredientId"] == "milk" and r["product"]["pack"] == [500, "ml"]
    assert not client.get("/api/products/barcode/8901234567890", headers=fresh).json()["found"]
    client.post("/api/products/barcode", headers=fresh, json={"code": "8901234567890", "product": {"name": "Spinach", "ingredientId": "spinach", "pack": [1, "bunch"]}})
    r = client.get("/api/products/barcode/8901234567890", headers=fresh).json()
    assert r["found"] and r["source"] == "you"
    assert client.get("/api/products/barcode/123", headers=fresh).status_code == 422


def test_open_food_facts_mapping(client, fresh, monkeypatch):
    monkeypatch.setattr(barcodes, "fetch_open_food_facts", lambda code: {
        "product_name": "Amul Taaza Toned Milk", "brands": "Amul", "product_quantity": "500",
        "product_quantity_unit": "ml", "categories_tags": ["en:dairies", "en:milks"]})
    r = client.get("/api/products/barcode/8901262150040", headers=fresh).json()
    assert r["found"] and r["product"]["ingredientId"] == "milk" and r["product"]["pack"] == [500, "ml"]


def test_open_food_facts_unknown_ingredient(client, fresh, monkeypatch):
    monkeypatch.setattr(barcodes, "fetch_open_food_facts", lambda code: {"product_name": "Chocolate cookies", "categories_tags": ["en:biscuits"]})
    r = client.get("/api/products/barcode/8901234000001", headers=fresh).json()
    assert r["found"] and r["product"]["ingredientId"] is None and r["product"]["pack"] is None


# --- Buying advice, shopping -------------------------------------------------------
def test_buying_advice(client, fresh):
    client.post("/api/inventory", headers=fresh, json=[{"ingredientId": "tomato", "quantity": 4, "storage": "room"}])
    client.post("/api/recipes/r1/cooked", headers=fresh)  # uses 3
    item = client.get("/api/inventory", headers=fresh).json()[0]
    client.post(f"/api/inventory/{item['id']}/discard", headers=fresh, json={"reason": "expired"})  # wastes 1
    a = client.get("/api/insights/buying", headers=fresh).json()["tomato"]
    assert a["wasteShare"] == 0.25 and a["buyLess"] and a["usedPerWeek"] == {"quantity": 1, "unit": "pieces"}


def test_shopping_dedupes_and_clears(client, fresh):
    client.post("/api/shopping", headers=fresh, json={"ingredientIds": ["atta", "atta"]})
    lst = client.post("/api/shopping", headers=fresh, json={"name": "Dish soap"}).json()
    assert [x["name"] for x in lst] == ["Wheat flour (atta)", "Dish soap"]
    client.patch(f"/api/shopping/{lst[0]['id']}", headers=fresh, json={"done": True})
    assert [x["name"] for x in client.delete("/api/shopping/done", headers=fresh).json()] == ["Dish soap"]


# --- Admin (FR9) --------------------------------------------------------------------
def test_admin_only(client, demo):
    assert client.get("/api/admin/stats", headers=demo).status_code == 403
    admin = login(client, "admin@recook.app", "admin123")
    s = client.get("/api/admin/stats", headers=admin).json()
    assert s["users"] == 10 and s["recipes"] == 18 and s["barcodes"] == 15
    client.put("/api/admin/ingredients/tomato/shelf", headers=admin, json={"room": 6, "fridge": 12, "freezer": 60})
    assert client.get("/api/ingredients/tomato/expiry?storage=room", headers=demo).json()["expiryDate"] == iso(6)
    r = client.post("/api/admin/recipes", headers=admin, json={"title": "Test", "ingredients": [["tomato", 2, "pieces"]]}).json()
    assert client.delete(f"/api/admin/recipes/{r['id']}", headers=admin).status_code == 200


def test_reset_demo(client, demo, fresh):
    before = len(client.get("/api/inventory", headers=demo).json())
    item = client.get("/api/inventory", headers=demo).json()[0]
    client.delete(f"/api/inventory/{item['id']}", headers=demo)
    client.post("/api/users/me/reset-demo", headers=demo)
    assert len(client.get("/api/inventory", headers=demo).json()) == before
    assert client.post("/api/users/me/reset-demo", headers=fresh).status_code == 403


def test_settings_default_offline_in_tests():
    assert get_settings().openfoodfacts_enabled is False


# --- Units, servings, passwords, re-seeding -----------------------------------------
def test_cooking_converts_units(client, fresh):
    client.post("/api/inventory", headers=fresh, json=[{"ingredientId": "cooked-rice", "quantity": 1, "unit": "kg"}])
    client.post("/api/recipes/r1/cooked", headers=fresh)  # Tomato Rice needs 400 g
    item = client.get("/api/inventory", headers=fresh).json()[0]
    assert item["quantity"] == 0.6 and item["unit"] == "kg"
    assert client.get("/api/logs", headers=fresh).json()[-1]["quantityKg"] == 0.4


def test_cooking_scales_with_servings(client, fresh):
    client.post("/api/inventory", headers=fresh, json=[{"ingredientId": "tomato", "quantity": 10}])
    assert client.post("/api/recipes/r1/cooked?servings_factor=-1", headers=fresh).status_code == 422
    client.post("/api/recipes/r1/cooked?servings_factor=2", headers=fresh)
    assert client.get("/api/inventory", headers=fresh).json()[0]["quantity"] == 4


def test_change_password(client, demo, fresh):
    url = "/api/users/me/password"
    assert client.post(url, headers=fresh, json={"current": "wrong", "new": "secret2"}).status_code == 400
    assert client.post(url, headers=fresh, json={"current": "secret1", "new": "secret2"}).status_code == 200
    login(client, "t@example.com", "secret2")
    assert client.post("/api/auth/login", json={"email": "t@example.com", "password": "secret1"}).status_code == 401
    assert client.post(url, headers=demo, json={"current": "demo123", "new": "secret2"}).status_code == 403


def test_starting_again_keeps_admin_changes(client):
    admin = login(client, "admin@recook.app", "admin123")
    client.put("/api/admin/ingredients/tomato/shelf", headers=admin, json={"room": 9, "fridge": 12, "freezer": 60})
    client.delete("/api/admin/recipes/r2", headers=admin)
    seed.main()
    tomato = next(i for i in client.get("/api/ingredients").json() if i["id"] == "tomato")
    assert tomato["shelf"]["room"] == 9
    assert "r2" not in [r["id"] for r in client.get("/api/recipes", headers=admin).json()]


def test_log_times_are_utc(client, fresh):
    item = client.post("/api/inventory", headers=fresh, json=[{"ingredientId": "onion", "quantity": 2}]).json()[0]
    client.post(f"/api/inventory/{item['id']}/discard", headers=fresh, json={"reason": "spoiled"})
    at = datetime.fromisoformat(client.get("/api/logs", headers=fresh).json()[-1]["at"])
    assert abs((datetime.now(timezone.utc) - at).total_seconds()) < 60


# --- LLM recipes (the provider is faked; the checks on its reply are real) -----------
def llm_recipe(**over):
    return {"title": "Spinach Pulao", "cuisine": "One-pot", "time": 20, "difficulty": "Easy", "why": "Saves the spinach.",
            "ingredients": [{"id": "spinach", "quantity": 1, "unit": "bunch"}], "steps": ["Chop the spinach.", "Cook with salt."], **over}


@pytest.fixture()
def llm(client, monkeypatch):
    """Returns a function that sets what the fake provider replies with."""
    s = get_settings()
    monkeypatch.setattr(s, "llm_base_url", "http://llm.test/v1")
    monkeypatch.setattr(s, "llm_model", "fake-model")
    monkeypatch.setattr(s, "llm_api_key", "k")
    sent = []

    def reply_with(recipes, status=200, raw=None):
        def post(url, **kw):
            sent.append((url, kw))
            content = raw if raw is not None else json.dumps({"recipes": recipes})
            return httpx.Response(status, json={"choices": [{"message": {"content": content}}]}, request=httpx.Request("POST", url))
        monkeypatch.setattr(recipe_ai.httpx, "post", post)
        return sent
    return reply_with


def generate(client, headers, items, diet=()):
    client.patch("/api/users/me/preferences", headers=headers, json={"diet": list(diet)})
    client.post("/api/inventory", headers=headers, json=items)
    return client.post("/api/recipes/generate", headers=headers, json={"force": True}).json()


SPINACH = [{"ingredientId": "spinach", "quantity": 1, "unit": "bunch"}, {"ingredientId": "paneer", "quantity": 200, "unit": "g"}]


def test_llm_recipes_are_used_and_amounts_capped(client, fresh, llm):
    sent = llm([llm_recipe(ingredients=[{"id": "spinach", "quantity": 5, "unit": "bunch"}])])
    out = generate(client, fresh, SPINACH)
    assert out["model"] == "fake-model" and [r["title"] for r in out["recipes"]] == ["Spinach Pulao"]
    assert out["recipes"][0]["ingredients"] == [["spinach", 1, "bunch"]]  # only 1 bunch in the kitchen
    url, kw = sent[0]
    assert url == "http://llm.test/v1/chat/completions" and kw["headers"]["Authorization"] == "Bearer k"
    assert "t@example.com" not in json.dumps(kw["json"])  # nothing personal leaves the server


@pytest.mark.parametrize("bad", [
    {"ingredients": [{"id": "spinach", "quantity": 1, "unit": "bunch"}, {"id": "broccoli", "quantity": 1, "unit": "pieces"}]},
    {"ingredients": [{"id": "spinach", "quantity": 1, "unit": "kg"}]},
    {"steps": []},
    {"time": "soon"},
])
def test_llm_bad_recipes_are_dropped(client, fresh, llm, bad):
    llm([llm_recipe(), llm_recipe(title="Bad One", **bad)])
    assert [r["title"] for r in generate(client, fresh, SPINACH)["recipes"]] == ["Spinach Pulao"]


def test_llm_must_respect_diet(client, fresh, llm):
    llm([llm_recipe(),
         llm_recipe(title="Palak Paneer", ingredients=[{"id": "paneer", "quantity": 100, "unit": "g"}]),
         llm_recipe(title="Creamy Spinach", steps=["Chop.", "Stir in the curd."]),
         llm_recipe(title="Spinach Mutton", steps=["Chop.", "Add mutton."])])
    assert [r["title"] for r in generate(client, fresh, SPINACH, ["vegan"])["recipes"]] == ["Spinach Pulao"]


@pytest.mark.parametrize("kw", [{"status": 429}, {"raw": "sorry, I can't"}, {"raw": "[]"}, {"raw": '{"recipes": null}'}])
def test_llm_failure_falls_back_to_templates(client, fresh, llm, kw):
    llm([], **kw)
    out = generate(client, fresh, SPINACH)
    assert out["model"] == "templates" and out["recipes"]
