"""Retinal OCT classification API.

Serves a MobileNetV2 model trained on the Kermany OCT2017 dataset (CNV, DME, DRUSEN, NORMAL),
plus simple account handling and a per-user scan history stored in SQLite.
"""
import io
import json
import os
import sqlite3
import time
import uuid
from collections import defaultdict, deque
from functools import wraps
from threading import Lock

import numpy as np
from dotenv import load_dotenv
from flask import Flask, g, jsonify, request, send_from_directory
from flask_cors import CORS
from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer
from PIL import Image, UnidentifiedImageError
from werkzeug.security import check_password_hash, generate_password_hash

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
load_dotenv(os.path.join(BASE_DIR, ".env"))

MODEL_PATH = os.environ.get("MODEL_PATH", os.path.join(BASE_DIR, "model", "oct_mobilenetv2.keras"))
RESULTS_PATH = os.environ.get("RESULTS_PATH", os.path.join(BASE_DIR, "model", "results.json"))
DB_PATH = os.environ.get("DB_PATH", os.path.join(BASE_DIR, "retina.db"))
UPLOAD_DIR = os.environ.get("UPLOAD_DIR", os.path.join(BASE_DIR, "uploads"))
SECRET_KEY = os.environ.get("SECRET_KEY")
FRONTEND_ORIGIN = os.environ.get("FRONTEND_ORIGIN", "http://localhost:3000")
TOKEN_MAX_AGE = 60 * 60 * 12
IMG_SIZE = 224
MAX_UPLOAD_BYTES = 10 * 1024 * 1024

if not SECRET_KEY:
    raise SystemExit("SECRET_KEY is not set. Copy backend/.env.example to backend/.env and set a long random value.")

CLASSES = [
    {"code": "CNV", "label": "Choroidal neovascularization", "severity": "urgent",
     "advice": "New, leaky vessels under the retina (wet AMD pattern). Refer to a retina specialist promptly."},
    {"code": "DME", "label": "Diabetic macular edema", "severity": "urgent",
     "advice": "Fluid in the macula caused by diabetic retinopathy. Refer for anti-VEGF or laser assessment."},
    {"code": "DRUSEN", "label": "Drusen", "severity": "routine",
     "advice": "Deposits under the retina (early AMD). Monitor with routine follow-up imaging."},
    {"code": "NORMAL", "label": "Normal retina", "severity": "none",
     "advice": "No signs of CNV, DME or drusen in this scan."},
]

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = MAX_UPLOAD_BYTES
CORS(app, resources={r"/api/*": {"origins": FRONTEND_ORIGIN}})
signer = URLSafeTimedSerializer(SECRET_KEY, salt="retina-auth")
if len(SECRET_KEY) < 32:
    raise SystemExit("SECRET_KEY is too short. Use at least 32 random characters.")
os.makedirs(UPLOAD_DIR, exist_ok=True)

# ---------------------------------------------------------------- model
model = None
model_error = None
if os.path.exists(MODEL_PATH):
    try:
        import tensorflow as tf  # imported lazily: slow, and only needed with a model present
        model = tf.keras.models.load_model(MODEL_PATH, compile=False)
        print(f"Model loaded from {MODEL_PATH}")
    except Exception as exc:  # noqa: BLE001 - report any load failure through /api/health
        model_error = f"Could not load model: {exc}"
else:
    model_error = f"Model file not found at {MODEL_PATH}. See training/README.md."
if model_error:
    print("WARNING:", model_error, "- prediction requests will return HTTP 503.")


@app.after_request
def security_headers(response):
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "no-referrer")
    response.headers.setdefault("Cross-Origin-Resource-Policy", "cross-origin")
    if request.path.startswith("/api/") and not request.path.endswith("/image"):
        response.headers.setdefault("Cache-Control", "no-store")
    return response


_hits = defaultdict(deque)
_hits_lock = Lock()


def rate_limited(limit, window):
    """Allow `limit` requests per `window` seconds per client IP (in-memory, single process)."""
    def decorator(view):
        @wraps(view)
        def wrapper(*args, **kwargs):
            key = (view.__name__, request.remote_addr)
            now = time.time()
            with _hits_lock:
                q = _hits[key]
                while q and q[0] <= now - window:
                    q.popleft()
                if len(q) >= limit:
                    return jsonify(error="Too many attempts. Please wait a minute and try again."), 429
                q.append(now)
            return view(*args, **kwargs)
        return wrapper
    return decorator


def preprocess(image_bytes):
    image = Image.open(io.BytesIO(image_bytes)).convert("RGB").resize((IMG_SIZE, IMG_SIZE))
    # The saved model contains MobileNetV2 preprocessing, so it takes raw 0-255 pixels.
    return np.expand_dims(np.asarray(image, dtype=np.float32), 0)


# ---------------------------------------------------------------- database
def db():
    if "db" not in g:
        g.db = sqlite3.connect(DB_PATH)
        g.db.row_factory = sqlite3.Row
    return g.db


@app.teardown_appcontext
def close_db(_exc):
    conn = g.pop("db", None)
    if conn is not None:
        conn.close()


def init_db():
    conn = sqlite3.connect(DB_PATH)
    conn.executescript("""
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            email TEXT NOT NULL UNIQUE,
            role TEXT NOT NULL CHECK (role IN ('clinician', 'researcher')),
            password_hash TEXT NOT NULL,
            created_at REAL NOT NULL
        );
        CREATE TABLE IF NOT EXISTS scans (
            id TEXT PRIMARY KEY,
            user_id INTEGER NOT NULL REFERENCES users(id),
            patient_ref TEXT,
            filename TEXT NOT NULL,
            stored_name TEXT NOT NULL,
            predicted TEXT NOT NULL,
            confidence REAL NOT NULL,
            probabilities TEXT NOT NULL,
            created_at REAL NOT NULL
        );
    """)
    conn.commit()
    conn.close()


init_db()


# ---------------------------------------------------------------- auth
_DUMMY_HASH = generate_password_hash(uuid.uuid4().hex)

def issue_token(user_id):
    return signer.dumps({"uid": user_id})


def login_required(view):
    @wraps(view)
    def wrapper(*args, **kwargs):
        header = request.headers.get("Authorization", "")
        token = header[7:] if header.startswith("Bearer ") else request.args.get("token", "")
        try:
            data = signer.loads(token, max_age=TOKEN_MAX_AGE)
        except SignatureExpired:
            return jsonify(error="Session expired, please log in again."), 401
        except BadSignature:
            return jsonify(error="Please log in."), 401
        user = db().execute("SELECT id, name, email, role FROM users WHERE id = ?", (data["uid"],)).fetchone()
        if user is None:
            return jsonify(error="Account not found."), 401
        g.user = dict(user)
        return view(*args, **kwargs)
    return wrapper


@app.post("/api/auth/signup")
@rate_limited(5, 60)
def signup():
    body = request.get_json(silent=True) or {}
    name = (body.get("name") or "").strip()
    email = (body.get("email") or "").strip().lower()
    password = body.get("password") or ""
    role = body.get("role") or "clinician"
    if not name or "@" not in email:
        return jsonify(error="Enter your name and a valid email."), 400
    if len(name) > 100 or len(email) > 254 or len(password) > 200:
        return jsonify(error="One of the fields is too long."), 400
    if len(password) < 8:
        return jsonify(error="Password must be at least 8 characters."), 400
    if role not in ("clinician", "researcher"):
        return jsonify(error="Unknown role."), 400
    try:
        cur = db().execute(
            "INSERT INTO users (name, email, role, password_hash, created_at) VALUES (?, ?, ?, ?, ?)",
            (name, email, role, generate_password_hash(password), time.time()))
        db().commit()
    except sqlite3.IntegrityError:
        return jsonify(error="An account with this email already exists."), 409
    user = {"id": cur.lastrowid, "name": name, "email": email, "role": role}
    return jsonify(token=issue_token(user["id"]), user=user), 201


@app.post("/api/auth/login")
@rate_limited(10, 60)
def login():
    body = request.get_json(silent=True) or {}
    email = (body.get("email") or "").strip().lower()
    row = db().execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
    # Check a hash even for unknown emails so response time does not reveal which accounts exist.
    stored = row["password_hash"] if row else _DUMMY_HASH
    if not check_password_hash(stored, body.get("password") or "") or row is None:
        return jsonify(error="Incorrect email or password."), 401
    user = {k: row[k] for k in ("id", "name", "email", "role")}
    return jsonify(token=issue_token(user["id"]), user=user)


@app.get("/api/auth/me")
@login_required
def me():
    return jsonify(user=g.user)


# ---------------------------------------------------------------- scans
def scan_json(row):
    probs = json.loads(row["probabilities"])
    cls = next(c for c in CLASSES if c["code"] == row["predicted"])
    return {
        "id": row["id"], "patientRef": row["patient_ref"], "filename": row["filename"],
        "createdAt": row["created_at"], "imageUrl": f"/api/scans/{row['id']}/image",
        "prediction": {**cls, "confidence": row["confidence"]},
        "probabilities": [{"code": c["code"], "label": c["label"], "value": probs[i]} for i, c in enumerate(CLASSES)],
    }


@app.post("/api/scans")
@login_required
@rate_limited(30, 60)
def create_scan():
    if model is None:
        return jsonify(error=model_error), 503
    file = request.files.get("image")
    if file is None or not file.filename:
        return jsonify(error="Attach an OCT image in the 'image' field."), 400
    raw = file.read()
    try:
        fmt = Image.open(io.BytesIO(raw)).format
        if fmt not in ("JPEG", "PNG"):
            return jsonify(error="Only JPG and PNG images are accepted."), 400
        x = preprocess(raw)
    except (UnidentifiedImageError, OSError):
        return jsonify(error="The file is not a readable image."), 400
    probs = model.predict(x, verbose=0)[0].astype(float).tolist()
    best = int(np.argmax(probs))
    scan_id = uuid.uuid4().hex[:12]
    stored = f"{scan_id}{'.png' if fmt == 'PNG' else '.jpg'}"
    with open(os.path.join(UPLOAD_DIR, stored), "wb") as fh:
        fh.write(raw)
    db().execute(
        "INSERT INTO scans VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        (scan_id, g.user["id"], (request.form.get("patientRef") or "").strip()[:64] or None,
         os.path.basename(file.filename)[:200], stored, CLASSES[best]["code"], probs[best],
         json.dumps(probs), time.time()))
    db().commit()
    row = db().execute("SELECT * FROM scans WHERE id = ?", (scan_id,)).fetchone()
    return jsonify(scan_json(row)), 201


@app.get("/api/scans")
@login_required
def list_scans():
    rows = db().execute("SELECT * FROM scans WHERE user_id = ? ORDER BY created_at DESC LIMIT 100",
                        (g.user["id"],)).fetchall()
    return jsonify(scans=[scan_json(r) for r in rows])


def own_scan(scan_id):
    return db().execute("SELECT * FROM scans WHERE id = ? AND user_id = ?", (scan_id, g.user["id"])).fetchone()


@app.get("/api/scans/<scan_id>")
@login_required
def get_scan(scan_id):
    row = own_scan(scan_id)
    return (jsonify(scan_json(row)), 200) if row else (jsonify(error="Scan not found."), 404)


@app.get("/api/scans/<scan_id>/image")
@login_required
def scan_image(scan_id):
    row = own_scan(scan_id)
    if row is None:
        return jsonify(error="Scan not found."), 404
    return send_from_directory(UPLOAD_DIR, row["stored_name"])


# ---------------------------------------------------------------- model info
@app.get("/api/metrics")
def metrics():
    if not os.path.exists(RESULTS_PATH):
        return jsonify(error="No evaluation results found."), 404
    with open(RESULTS_PATH) as fh:
        data = json.load(fh)
    data["classDetails"] = CLASSES
    return jsonify(data)


@app.get("/api/health")
def health():
    return jsonify(status="ok", model_status="ready" if model is not None else "missing_model",
                   detail=model_error, classes=[c["code"] for c in CLASSES])


@app.errorhandler(413)
def too_large(_err):
    return jsonify(error="Image is larger than 10 MB."), 413


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=int(os.environ.get("PORT", 5000)), debug=False)
