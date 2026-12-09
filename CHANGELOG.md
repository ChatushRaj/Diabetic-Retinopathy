# Changelog

All notable changes to this project are listed here. Dates are in YYYY-MM-DD.

## 2026-12-09

### Added
- MobileNetV2 model trained on Kermany OCT2017 (`backend/model/oct_mobilenetv2.keras`): 99.17 % accuracy on the
  968-scan test set, macro F1 0.992. Training notebook and run record under `training/`.
- Working analysis pipeline: Flask API with accounts, per-user scan history, metrics endpoint and health check.
- Web app pages wired to the API: sign-up, login, upload, results, history and model performance.
- Twelve held-out test scans in `samples/` and a walkthrough video in `docs/`.
- API tests (including a real prediction), CI, Dependabot, security policy, contribution guide and templates.
- Security hardening: rate limits, security headers, timing-safe login, JPEG/PNG-only uploads, minimum key length.

### Changed
- Moved to `ChatushRaj/Diabetic-Retinopathy` with the original commits and authorship preserved.
- Updated Next.js to 15.5 and removed unused UI dependencies (0 known vulnerabilities).

### Removed
- Supabase client and the key that had been committed (also removed from history).
- Mock API routes and hard-coded results and metrics.

## 2026-01-13

### Added
- Initial full-stack application by A. S. D. S. Rao.
