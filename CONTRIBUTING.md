# Contributing

Thanks for your interest. This is a research and portfolio project, so the code is public for viewing and evaluation
only; see [LICENSE](LICENSE). Bug reports and suggestions are welcome as issues. Please ask before opening a larger
pull request.

## Development setup

```bash
# Backend
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env            # set SECRET_KEY
python app.py                   # http://127.0.0.1:5000

# Web app (from the repository root)
npm install
npm run dev                     # http://localhost:3000
```

## Before opening a pull request

```bash
python -m pytest backend/tests -q      # API tests, including a real prediction with the shipped model
npm run typecheck
npm run build
```

CI runs the same checks plus `pip-audit` and `npm audit`.

## Guidelines

- Never commit secrets, `.env` files, real patient images or identifiers. Use the public scans in `samples/`.
- Keep reported metrics tied to evidence: if you retrain, commit the run's `results.json` under `training/runs/`
  together with the new model and update the README from it.
- Keep the API honest: when something cannot be computed, return an error rather than a placeholder result.
- Follow the existing style (`.editorconfig`): 2-space indentation for TypeScript, 4 spaces for Python.
- Add an entry to `CHANGELOG.md` for user-facing changes.

## Code of conduct

Participation is covered by the [Code of Conduct](CODE_OF_CONDUCT.md).
