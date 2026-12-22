# Demo Signup (intentionally vulnerable)

This is a tiny signup server used as the opening demo target for Backtrack. It accepts signup requests and validates email addresses with a known-vulnerable regular expression.

## Intentional vulnerability

The email validator in `src/validate-email.mjs` uses the pre-fix zod email regex affected by CVE-2023-4316 (catastrophic backtracking / ReDoS). The advisory is credited in the source: https://github.com/advisories/GHSA-m95q-7qp3-xv42.

This example is intentionally vulnerable for demonstration purposes. Do not use this validator in production.

## What it exposes

- `POST /signup` with JSON body `{ "email": "..." }`
  - returns `201` with `{ "ok": true, "email": "..." }` when the email is accepted
  - returns `400` with an error when the email is invalid or the JSON body is malformed
- `GET /health` returns `200` with `{ "ok": true }`

Each request is logged with its duration in milliseconds.

## Run

```bash
node server.mjs
```

The server listens on `PORT` (default `3000`).

## Test

```bash
npm test
```

## Backtrack's job

Backtrack's job is to detect the dangerous regex, prove the slowdown with a sandboxed attack, and fix `src/validate-email.mjs` overnight with evidence that the replacement is safe and behaviorally understood.
