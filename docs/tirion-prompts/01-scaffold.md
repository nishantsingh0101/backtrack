# Task 01: scaffold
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

## Exact dependency versions (use these; your sandbox has no network)
dependencies: "@future-agi/omega-core": "^1.9.0", "@future-agi/omega-sdk": "^1.9.0", "@future-agi/omega-memory": "^1.9.0",
"recheck": "^4.6.2", "refa": "^0.12.1", "scslre": "^0.3.0", "regexp-ast-analysis": "^0.7.1", "acorn": "^8.19.2"
devDependencies: "typescript": "^5.9.3", "tsx": "^4.23.16", "@types/node": "^22.10.0"
`npm install` is run by the maintainer outside the sandbox. If `node_modules` is missing, write every file, check
that package.json is valid JSON (`node -e "JSON.parse(require('fs').readFileSync('package.json','utf8'))"`), and say
"needs npm install" in your summary instead of trying the network.
