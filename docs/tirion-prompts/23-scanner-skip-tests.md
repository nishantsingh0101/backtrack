Task: stop the local regex scan from reporting regexes in test files and in code comments.

File: src/agents/index.ts, function scanLocalRegexes (around line 307). Only change this function (plus small helpers next to it) and its tests.

Problem: on a real run the local scan reported 40 cases in this repo and 35 of them were regex literals inside *.test.ts files (deliberate reference regexes used as oracles in differential tests, and patterns inside assert.match). One more was a regex quoted inside a JSDoc comment. These are not production code and cannot be fixed, so the night shift wasted hours on them. SonarQube already ignores them.

Required behaviour:
1. Skip test files entirely. A file is a test file if its name matches /\.(test|spec)\.[cm]?[jt]sx?$/ or any directory segment of its path relative to localPath is one of: test, tests, __tests__, __mocks__, fixtures, spec. Use a simple string check on path segments, not a new regex with nested quantifiers.
2. Skip directories also named: coverage, .tirion, .worktrees (in addition to node_modules, .git, dist, runs).
3. Ignore regex-looking text inside comments:
   - a line whose trimmed text starts with //, /*, or * is skipped;
   - track block comments across lines: from a line containing /* until the line containing the matching */, skip;
   - on a normal line, ignore any match whose start index is after a // that begins a line comment. Keep this simple and linear (indexOf based). Do not try to parse strings perfectly.
4. Sonar-issue cases (part 1 of scout) must not change at all.
5. Do not add any regex with nested or overlapping quantifiers. Prefer plain string methods.

Tests (add to src/agents/index.test.ts, node:test, AAA style):
- temp dir containing: src/a.ts with `const r = /^(a+)+$/;` (must be found); src/a.test.ts with the same literal (must NOT be found); test/b.js with the same literal (must NOT be found); src/c.ts where the literal is only inside `// old: /^(a+)+$/` (must NOT be found); src/d.ts where the literal is only inside a multi-line /** ... */ block (must NOT be found); src/e.ts with `const x = 1; // see /^(a+)+$/` (must NOT be found).
- scout with a fake sonar returning [] returns exactly one case, file src/a.ts.
- existing scout tests still pass.

Verification you must run before finishing: `npx tsc --noEmit` (0 errors) and `npm test` (all pass). Report the test count.
Do not touch runs/, docs/, README.md or any other file. Do not commit.
