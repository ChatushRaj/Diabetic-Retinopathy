"""API tests. Run from the repository root: python -m pytest backend/tests -q"""
import importlib
import io
import os
import sys
from pathlib import Path

import pytest

BACKEND = Path(__file__).resolve().parents[1]
ROOT = BACKEND.parent
SAMPLES = ROOT / "samples"
MODEL = BACKEND / "model" / "oct_mobilenetv2.keras"
sys.path.insert(0, str(BACKEND))


def load_app(tmp_path, model_path):
    os.environ.update({
        "SECRET_KEY": "test-secret-key-that-is-long-enough-1234567890",
        "DB_PATH": str(tmp_path / "test.db"),
        "UPLOAD_DIR": str(tmp_path / "uploads"),
        "MODEL_PATH": str(model_path),
    })
    sys.modules.pop("app", None)
    module = importlib.import_module("app")
    module.app.config["TESTING"] = True
    module._hits.clear()
    return module


@pytest.fixture
def no_model(tmp_path):
    return load_app(tmp_path, tmp_path / "missing.keras")


@pytest.fixture(scope="module")
def with_model(tmp_path_factory):
    if not MODEL.exists():
        pytest.skip("model file not present")
    pytest.importorskip("tensorflow")
    return load_app(tmp_path_factory.mktemp("model"), MODEL)


def signup(client, email="a@example.org", password="correct-horse-1"):
    return client.post("/api/auth/signup", json={"name": "Dr. Test", "email": email,
                                                  "password": password, "role": "clinician"})


def auth(token):
    return {"Authorization": f"Bearer {token}"}


def test_health_reports_missing_model(no_model):
    data = no_model.app.test_client().get("/api/health").get_json()
    assert data["model_status"] == "missing_model"


def test_security_headers(no_model):
    res = no_model.app.test_client().get("/api/health")
    assert res.headers["X-Content-Type-Options"] == "nosniff"
    assert res.headers["X-Frame-Options"] == "DENY"
    assert res.headers["Cache-Control"] == "no-store"


def test_signup_login_and_me(no_model):
    c = no_model.app.test_client()
    res = signup(c)
    assert res.status_code == 201
    login = c.post("/api/auth/login", json={"email": "A@example.org", "password": "correct-horse-1"})
    assert login.status_code == 200
    me = c.get("/api/auth/me", headers=auth(login.get_json()["token"]))
    assert me.get_json()["user"]["email"] == "a@example.org"


def test_password_is_hashed(no_model):
    c = no_model.app.test_client()
    signup(c)
    import sqlite3
    row = sqlite3.connect(os.environ["DB_PATH"]).execute("SELECT password_hash FROM users").fetchone()
    assert "correct-horse-1" not in row[0]


def test_wrong_password_and_unknown_email_look_the_same(no_model):
    c = no_model.app.test_client()
    signup(c)
    wrong = c.post("/api/auth/login", json={"email": "a@example.org", "password": "nope-nope-1"})
    unknown = c.post("/api/auth/login", json={"email": "b@example.org", "password": "nope-nope-1"})
    assert wrong.status_code == unknown.status_code == 401
    assert wrong.get_json() == unknown.get_json()


def test_duplicate_email_and_weak_password_rejected(no_model):
    c = no_model.app.test_client()
    assert signup(c).status_code == 201
    assert signup(c).status_code == 409
    assert signup(c, email="c@example.org", password="short").status_code == 400


def test_login_is_rate_limited(no_model):
    c = no_model.app.test_client()
    codes = [c.post("/api/auth/login", json={"email": "x@example.org", "password": "whatever-1"}).status_code
             for _ in range(12)]
    assert codes[-1] == 429


def test_protected_routes_need_a_valid_token(no_model):
    c = no_model.app.test_client()
    assert c.get("/api/scans").status_code == 401
    assert c.get("/api/scans", headers=auth("forged.token.value")).status_code == 401


def test_analysis_without_model_returns_503(no_model):
    c = no_model.app.test_client()
    token = signup(c).get_json()["token"]
    res = c.post("/api/scans", headers=auth(token),
                 data={"image": (io.BytesIO(b"x"), "scan.jpg")}, content_type="multipart/form-data")
    assert res.status_code == 503


def test_non_image_upload_rejected(with_model):
    c = with_model.app.test_client()
    token = signup(c, email="u1@example.org").get_json()["token"]
    res = c.post("/api/scans", headers=auth(token),
                 data={"image": (io.BytesIO(b"not an image"), "scan.jpg")}, content_type="multipart/form-data")
    assert res.status_code == 400


def test_held_out_dme_scan_is_classified_and_private(with_model):
    c = with_model.app.test_client()
    token = signup(c, email="u2@example.org").get_json()["token"]
    sample = next(SAMPLES.glob("DME-*.jpeg"))
    with open(sample, "rb") as fh:
        res = c.post("/api/scans", headers=auth(token), data={"image": (fh, sample.name), "patientRef": "MRN-1"},
                     content_type="multipart/form-data")
    assert res.status_code == 201
    scan = res.get_json()
    assert scan["prediction"]["code"] == "DME"
    assert abs(sum(p["value"] for p in scan["probabilities"]) - 1) < 1e-3

    other = signup(c, email="u3@example.org").get_json()["token"]
    assert c.get(f"/api/scans/{scan['id']}", headers=auth(other)).status_code == 404
    assert c.get(f"/api/scans/{scan['id']}/image", headers=auth(other)).status_code == 404
