# Task 10: demo target app (for the video's opening shot)
Work ONLY inside `examples/demo-signup/` (create it). Plain Node.js (>= 22.18), no dependencies, ESM.
- `server.mjs`: an http server on PORT (default 3000) with `POST /signup` (JSON body `{ "email": "..." }`) and
  `GET /health` (returns `{ "ok": true }`). `/signup` validates the email with the regex in `src/validate-email.mjs`
  and answers 201 (valid) or 400 (invalid). Log each request with its duration in ms.
- `src/validate-email.mjs`: exports `isEmail(s)` using EXACTLY this regex, copied from zod before its fix for
  CVE-2023-4316 (credit it in a comment with the advisory link https://github.com/advisories/GHSA-m95q-7qp3-xv42):
  `/^([A-Z0-9_+-]+\.?)*[A-Z0-9_+-]@([A-Z0-9][A-Z0-9\-]*\.)+[A-Z]{2,}$/i`
- `test/validate-email.test.mjs` (node:test): normal emails accepted (a@b.co, first.last+tag@mail.example.org),
  obvious non-emails rejected. Do NOT include the attack string in tests.
- `README.md` for the example: what it is, that it is intentionally vulnerable, how to run it
  (`node server.mjs`), and that Backtrack's job is to fix `src/validate-email.mjs` overnight.
- `package.json` with `"type": "module"` and `"test": "node --test test/"`.
Never use the em dash character. Do not touch anything outside examples/demo-signup/.
