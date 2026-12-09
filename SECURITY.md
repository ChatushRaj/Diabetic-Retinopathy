# Security policy

## Reporting a vulnerability

Please report security issues privately, not as a public issue. Use **Report a vulnerability** under the repository's
[Security tab](https://github.com/ChatushRaj/Diabetic-Retinopathy/security/advisories/new), or contact the maintainer
at chatushraj@gmail.com.

Include what you found, how to reproduce it and what an attacker could do with it. You will get an acknowledgement
within a few days.

Never test with real patient images or identifiers. Run the project locally and use the de-identified public scans in
[`samples/`](samples/).

## Supported versions

This is a research and portfolio project. Fixes land on `main`; there are no maintained release branches.

## What the project already does

| Area | Measure |
|---|---|
| Passwords | Hashed with salted `scrypt` (Werkzeug); never stored or logged in plain text |
| Sessions | Tokens signed with `SECRET_KEY` (itsdangerous) and expiring after 12 hours; the server refuses to start without a key of at least 32 characters |
| Login responses | The same message and status for an unknown email and a wrong password, and a hash is checked in both cases so timing does not reveal which accounts exist |
| Rate limits | Login 10/min, sign-up 5/min and scan analysis 30/min per IP address |
| Authorisation | Every scan route checks the token server-side; users can only read their own scans and images (other users get 404) |
| Uploads | 10 MB ceiling; only files that decode as JPEG or PNG are accepted; stored under random names, outside any web root |
| SQL | Every value is a bound parameter |
| Headers | `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, and `Cache-Control: no-store` on API responses |
| CORS | Only the configured `FRONTEND_ORIGIN` may call the API from a browser |
| Errors | Stack traces never reach the client; the Flask debugger is off |
| Secrets | Never committed. `backend/.env.example` documents every variable and `.env` is git-ignored. A Supabase key committed in the original upstream project was removed from this repository's history |
| Dependencies | CI runs `npm audit` and `pip-audit` on every push; Dependabot proposes weekly updates |
| Model | The API returns HTTP 503 when no model is loaded instead of inventing a result |

## Known limitations

- The session token is kept in `localStorage`, so a cross-site scripting bug in the web app could read it. The app
  renders no user-supplied HTML, but a cookie-based session would be stronger.
- Scan images are fetched with the token in the query string so an `<img>` tag can load them; such URLs can end up in
  browser history.
- Rate limits are kept in memory, so they reset on restart and are per process.
- SQLite and local disk are fine for one server; a shared deployment would need a server database and object storage.
- This is not a certified medical device and has not been validated for clinical use.
