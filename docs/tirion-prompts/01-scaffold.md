# Task 01 — scaffold
Read AGENTS.md and docs/SPEC.md first. Create the project skeleton only (no features yet).
- package.json: name `backtrack`, type module, engines node >=22.18, bin `backtrack` -> dist/cli.js.
  Scripts: build (tsc), test (node --test with tsx or compiled), lint, start.
- Dependencies: @future-agi/omega-core, @future-agi/omega-sdk, @future-agi/omega-memory, recheck, refa,
  scslre, regexp-ast-analysis, acorn. Dev: typescript, tsx, @types/node. NOTHING from the @omega scope.
- tsconfig (strict, NodeNext), src/cli.ts with subcommands run|drill|backtest|report|doctor that print "not yet".
- sonar-project.properties (projectKey from env placeholder comment, sources=src, tests=src/**/*.test.ts excluded
  from sources), .env.example (SONAR_TOKEN, GITHUB_TOKEN, TIRION_BIN, model key names), .gitignore (node_modules,
  dist, .env, runs/*/tmp), LICENSE (MIT), backtrack.config.example.json per SPEC.
- `backtrack doctor`: checks node version, tirion on PATH, gh auth, SONAR_TOKEN present; prints a table.
Acceptance: `npm install && npm run build && npm test && node dist/cli.js doctor` all succeed.
