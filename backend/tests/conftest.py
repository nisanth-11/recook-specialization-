import os
import tempfile

# A throwaway SQLite file; set TEST_DATABASE_URL to run the same tests on PostgreSQL
os.environ["DATABASE_URL"] = os.environ.get("TEST_DATABASE_URL") or "sqlite:///" + os.path.join(tempfile.mkdtemp(), "test.db").replace("\\", "/")
os.environ["LLM_BASE_URL"] = ""
os.environ["OPENFOODFACTS_ENABLED"] = "false"  # tests never touch the network

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app import seed  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture()
def client():
    seed.main(reset=True)
    with TestClient(app) as c:
        yield c


def login(client, email="demo@recook.app", password="demo123"):
    r = client.post("/api/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['token']}"}


@pytest.fixture()
def demo(client):
    return login(client)


@pytest.fixture()
def fresh(client):
    """A brand-new user with an empty kitchen."""
    r = client.post("/api/auth/register", json={"name": "Test", "email": "t@example.com", "password": "secret1"})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['token']}"}
