<div align="center">

# 👁️ RetinaScan OCT: Diabetic Retinopathy and Retinal Disease Screening

**MobileNetV2 classification of retinal OCT scans into choroidal neovascularization, diabetic macular edema, drusen and normal, served through a Flask API and a Next.js clinical dashboard.**

[![Python](https://img.shields.io/badge/Python-3.10+-3776AB?logo=python&logoColor=white)](#)
[![TensorFlow](https://img.shields.io/badge/TensorFlow-Keras%203-FF6F00?logo=tensorflow&logoColor=white)](#)
[![Flask](https://img.shields.io/badge/Flask-000000?logo=flask&logoColor=white)](#)
[![Next.js](https://img.shields.io/badge/Next.js-15-000000?logo=nextdotjs&logoColor=white)](#)
[![CI](https://github.com/ChatushRaj/Diabetic-Retinopathy/actions/workflows/ci.yml/badge.svg)](https://github.com/ChatushRaj/Diabetic-Retinopathy/actions/workflows/ci.yml)
[![License: All rights reserved](https://img.shields.io/badge/License-All%20rights%20reserved-red.svg)](LICENSE)

📄 *Based on our paper at **IEEE ICDICI 2025***

</div>

---

## ▶ Walkthrough video (1 min 30 s)

[![Walkthrough: a clinician uploads an OCT scan and gets a diabetic macular edema finding](docs/images/walkthrough-poster.jpg)](docs/walkthrough.mp4)

[Watch the walkthrough](docs/walkthrough.mp4), recorded from the running app with the included model. A clinician creates an account and analyses three held-out test scans (diabetic macular edema, normal and drusen, each classified correctly), then opens the scan history and the model's test-set performance.

## Overview

Diabetic macular edema (DME) is the most common cause of vision loss in diabetic retinopathy, and optical coherence tomography (OCT) is how it is diagnosed. This project classifies a single OCT B-scan into one of four categories and tells the clinician what the finding means:

| Class | Meaning | Suggested action |
|---|---|---|
| **CNV** | Choroidal neovascularization (wet AMD) | Urgent referral |
| **DME** | Diabetic macular edema | Urgent referral |
| **DRUSEN** | Drusen (early AMD) | Routine follow-up |
| **NORMAL** | Healthy retina | None |

## Results

Trained on the [Kermany OCT2017 dataset](https://data.mendeley.com/datasets/rscbjbr9sj) (83,484 training scans) and evaluated on its separate test set of 968 scans from patients not seen in training:

| Metric | Value |
|---|:---:|
| Test accuracy | **99.17 %** (960 / 968) |
| Macro F1 | 0.992 |
| ROC AUC (one-vs-rest) | 0.9995 – 1.0000 for every class |

| Class | Precision | Recall |
|---|:---:|:---:|
| CNV | 100.0 % | 98.8 % |
| DME | 98.8 % | 99.2 % |
| DRUSEN | 99.6 % | 99.2 % |
| NORMAL | 98.4 % | 99.6 % |

<p align="center">
  <img src="docs/images/training-results.png" alt="Loss and accuracy curves over 10 epochs and the test-set confusion matrix with 8 errors out of 968" width="900">
</p>

Validation accuracy (92.4 %, measured on 10 % of the training scans) is lower than test accuracy. That is expected for this dataset: the official test set was curated separately and is cleaner than the training split. All 8 test errors are between neighbouring findings (3 CNV read as DME, 2 DME and 2 drusen read as normal, 1 normal read as drusen). The exact run is in [`training/runs/2026-12-kaggle/results.json`](training/runs/2026-12-kaggle/results.json).

## Model and training

- **Backbone:** MobileNetV2 pre-trained on ImageNet, 224 × 224 input, with a global-average-pool, dropout 0.3 and a 4-way softmax head. The preprocessing is part of the saved model, so the API passes raw pixels.
- **Schedule:** 3 epochs training only the new head (Adam, lr 1e-3), then 7 epochs fine-tuning the top layers of MobileNetV2 (lr 1e-4, reduce-on-plateau). The best epoch by validation accuracy is kept.
- **Imbalance:** CNV has 4.3 × more training scans than drusen, so the loss uses inverse-frequency class weights.
- **Augmentation:** horizontal flip, small rotation, zoom and contrast changes.
- **Reproduce:** [`training/train_oct_mobilenetv2.ipynb`](training/train_oct_mobilenetv2.ipynb) runs as-is on Kaggle with the `paultimothymooney/kermany2018` dataset attached and a GPU (about 95 minutes on a T4).

## Application

```mermaid
flowchart LR
    W[Next.js dashboard] -- REST + signed token --> API
    API[Flask API] --> DB[(SQLite<br/>accounts and scan history)]
    API --> ML[TensorFlow<br/>MobileNetV2]
```

- **Accounts:** sign-up and login with hashed passwords (Werkzeug) and signed, expiring tokens; roles for clinicians and researchers.
- **Analysis:** upload a JPG or PNG OCT scan, optionally with a patient reference, and get the finding, its confidence, the probability of every class and the suggested action.
- **History:** every scan is stored per user and can be reopened with its image.
- **Model performance:** the dashboard shows the real test-set metrics, confusion matrix and training curves from the saved evaluation.
- **Fails loudly:** without a model file the API still starts, but `/api/health` reports `missing_model` and analysis requests return HTTP 503 instead of made-up results.
- **Security:** salted password hashes, expiring signed tokens, rate-limited login, per-user access checks, JPEG/PNG-only uploads and security headers. See [SECURITY.md](SECURITY.md) for the full list and known limitations.

## Quality

- 11 API tests ([`backend/tests`](backend/tests)) cover sign-up and login, rate limiting, access between users, upload validation, the no-model case and a real prediction on a held-out DME scan.
- [CI](.github/workflows/ci.yml) runs the tests, type-checks and builds the web app, and audits both Python and npm dependencies on every push; Dependabot proposes updates weekly.

## Getting started

Prerequisites: Python 3.10+, Node.js 18+. The trained model is included (`backend/model/oct_mobilenetv2.keras`, 25 MB).

### 1 · Backend

```bash
cd backend
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env                                    # then set SECRET_KEY to a long random string
python app.py                                           # → http://127.0.0.1:5000
```

### 2 · Web app

```bash
npm install
npm run dev                                             # → http://localhost:3000
```

The web app calls `http://127.0.0.1:5000` by default; set `NEXT_PUBLIC_API_URL` to use another address. Create an account, then try the held-out test scans in [`samples/`](samples/) (three per class; the model classifies all 12 correctly).

### API

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/api/auth/signup`, `/api/auth/login` | Create an account or sign in; returns a token |
| `POST` | `/api/scans` | Analyse an OCT image (`image` field, optional `patientRef`) |
| `GET` | `/api/scans`, `/api/scans/<id>` | Scan history and a single result |
| `GET` | `/api/metrics` | Test-set evaluation of the deployed model |
| `GET` | `/api/health` | Server and model status |

## Project structure

```
Diabetic-Retinopathy/
├── app/                     Next.js pages: landing, login, signup, dashboard, upload, results, performance
├── components/              Auth forms, dashboard layout, upload form, results view, UI kit
├── lib/api.ts               Typed client for the Flask API and session handling
├── backend/
│   ├── app.py               Flask API: auth, analysis, history, metrics
│   ├── model/               oct_mobilenetv2.keras + results.json
│   └── requirements.txt
├── backend/tests/           API tests (pytest)
├── training/                Training notebook and the run's results
├── samples/                 12 held-out OCT test scans
└── docs/                    Walkthrough video and figures
```

## Publication and authors

U. Sakthi, T. C. Raj, A. S. D. S. Rao, "Prediction and Classification of Diabetic Retinopathy by Optical Coherence Tomography Images," *2025 International Conference on Data Intelligence and Cognitive Informatics (ICDICI)*, pp. 840–845, 2025. [doi:10.1109/ICDICI66477.2025.11135394](https://doi.org/10.1109/ICDICI66477.2025.11135394)

The original web application was started by A. S. D. S. Rao ([@Appajisdsrao](https://github.com/Appajisdsrao)); his commits are kept in this repository's history. This version adds the trained model, the working analysis pipeline and accounts, and replaces the placeholder results.

Dataset: Kermany D, Goldbaum M, Cai W et al. Identifying Medical Diagnoses and Treatable Diseases by Image-Based Deep Learning. *Cell* 172(5):1122–1131, 2018 (CC BY 4.0).

## Disclaimer

This is a research prototype for decision support. It is not a medical device, and every finding must be confirmed by a qualified ophthalmologist.

## License

Copyright © 2025–2026 Chatush Raj Thotamsetty and A. S. D. S. Rao. All rights reserved. See [LICENSE](LICENSE).

[Security policy](SECURITY.md) · [Contributing](CONTRIBUTING.md) · [Code of conduct](CODE_OF_CONDUCT.md) · [Changelog](CHANGELOG.md)
