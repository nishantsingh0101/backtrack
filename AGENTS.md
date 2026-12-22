# Instructions for Tirion (read before every task)

You are building **Backtrack**: a security night shift that stops one input from freezing a server.
Read `docs/SPEC.md` before any task. Do exactly one task file from `docs/tirion-prompts/` at a time.
Ignore `docs/video/`, `docs/submission/` and `README.md`: the team maintains those by hand.

## Rules
- TypeScript, ESM, Node.js >= 22.18. Strict mode. No `any` unless unavoidable (then comment why).
- Omega packages come ONLY from the `@future-agi` scope: `@future-agi/omega-core`, `@future-agi/omega-sdk`,
  `@future-agi/omega-memory`. **Never install anything from the `@omega` scope.**
- Every decision that merges code is **deterministic code**, never a model's opinion. Models may only write
  explanations and propose regex rewrites.
- Every attack string is executed **only in a child process with a hard timeout**, never in the main process,
  never against a network service.
- Write tests with `node:test` next to each module (`*.test.ts`). `npm test` must pass before you finish.
- Keep SonarQube clean: no new issues on the code you touch. Do not weaken or change the quality gate.
- No secrets in code. Read tokens from environment variables listed in `.env.example`.
- Small functions (< 50 lines), clear names, explicit error handling, no silent `catch {}`.
- Never use the em dash character (U+2014) anywhere: code, comments, UI text, reports, logs or docs. Use a comma, colon or hyphen instead.
- When a task is done, print a short summary: files changed, tests added, anything you could not do.
