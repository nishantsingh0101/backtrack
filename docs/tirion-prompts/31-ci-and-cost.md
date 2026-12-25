Task: continuous integration on GitHub, and spending caps per night and per case.

Part A, CI. Create .github/workflows/ci.yml:
- on push to main and on pull_request;
- jobs on ubuntu-latest and windows-latest, Node 22.x (matrix), `npm ci`, `npx tsc --noEmit`, `npm test`;
- on ubuntu only, also run coverage with node's built-in coverage:
  `node --import tsx --test --experimental-test-coverage --test-coverage-exclude='**/*.test.ts' --test-coverage-exclude='**/node_modules/**' "src/**/*.test.ts"`
  and fail the job if the "all files" line coverage is below 80 (write a tiny script scripts/check-coverage.mjs that reads the test output from stdin, finds the `all files` row, parses the line % and exits 1 below the threshold given as argv[2]; no regex with nested quantifiers, split on "|");
- also run `npm run demo` on ubuntu if a "demo" script exists in package.json (skip the step otherwise);
- permissions: contents: read. No secrets are used. Pin actions to major versions (actions/checkout@v4, actions/setup-node@v4) with cache: npm.
- Tests that need Tirion, gh or SonarQube must already skip themselves when those are missing; if any test fails on CI for that reason, make it skip cleanly with a clear message instead (check with `npm test` while TIRION_BIN points to a missing file and SONAR_TOKEN is unset).

Part B, spending caps. Read src/run/night.ts (costUsd in the report, the case loop, shouldStop), src/fixer/tirion.ts (where Tirion's result JSON is parsed; it reports usage and estimated USD).
- Optional config fields `maxUsdPerNight` and `maxUsdPerCase` (numbers > 0, validated).
- After each Tirion attempt add its reported cost (from the result JSON; 0 when absent) to the case and the night totals, stored in the report as caseEntry.costUsd and report.costUsd.
- If a case passes maxUsdPerCase, stop fixing it: decision 'needs-human', reason `budget: case spent $X of $Y`.
- If the night passes maxUsdPerNight, start no new case: log `NIGHT_STOP reason=budget spent=$X cap=$Y` and finish the night normally (NIGHT_END).
- Show spent / cap in the morning report header when caps are set.
- Add both fields to backtrack.config.example.json (20 and 1).

Tests (node:test, AAA): cost accumulates from fake Tirion results; per-case cap marks needs-human; night cap stops new cases and still writes NIGHT_END; caps absent changes nothing; check-coverage.mjs passes at 85 with threshold 80 and fails at 75.

Run `npx tsc --noEmit` (0 errors) and `npm test` (all pass) before finishing, and report the test count. Do not touch runs/, docs/, README.md. Do not commit.

Part C, SonarQube Cloud analysis from CI with coverage (so the project page shows coverage).
- Add a script "coverage:lcov" to package.json that writes coverage/lcov.info using node's built-in test runner:
  `node --import tsx --test --experimental-test-coverage --test-reporter=lcov --test-reporter-destination=coverage/lcov.info --test-reporter=spec --test-reporter-destination=stdout --test-coverage-exclude="**/*.test.ts" --test-coverage-exclude="**/node_modules/**" "src/**/*.test.ts"`
  (create the coverage folder first in a cross-platform way, e.g. a tiny node -e mkdirSync; add coverage/ to .gitignore).
- In ci.yml add a job `sonar` on ubuntu-latest (needs: test) that checks out with fetch-depth: 0, runs npm ci and npm run coverage:lcov, then uses SonarSource/sonarqube-scan-action@v5 with env SONAR_TOKEN: ${{ secrets.SONAR_TOKEN }} and SONAR_HOST_URL: https://sonarcloud.io. Skip the job when the secret is empty (use an `if:` on a step-level env check, since secrets cannot be used directly in job-level if).
- Create sonar-project.properties settings for CI (the file exists: read it and keep its keys) with:
  sonar.organization=nishantsingh0101, sonar.projectKey=nishantsingh0101_backtrack, sonar.sources=src,examples,scripts, sonar.tests=src,examples, sonar.test.inclusions=**/*.test.ts,**/*.test.mjs,examples/**/test/**, sonar.exclusions=**/*.test.ts,**/*.test.mjs,**/fixtures/**, sonar.javascript.lcov.reportPaths=coverage/lcov.info, sonar.coverage.exclusions=examples/**,scripts/**,src/**/*.test.ts, sonar.sourceEncoding=UTF-8.
- Delete .sonarcloud.properties only if CI analysis makes it unused (it is the Automatic Analysis config); say in your answer that Automatic Analysis must be switched off in SonarQube Cloud for the CI scan to run.
