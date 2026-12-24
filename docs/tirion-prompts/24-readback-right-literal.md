Task: when a line holds more than one regex literal, read back the rewrite of the flagged literal, not the first literal on the line.

File: src/fixer/tirion.ts, function readRegexFromFile (around line 566) and its one caller in the same file (around line 775). Only change these, small helpers next to them, and their tests.

Problem: on a real run, src/rules.ts in marked had lines like
  .replace(/hr/g, / {0,3}(?:(?:-[\t ]*){3,}|(?:_[ \t]*){3,})(?:\n+|$)/)
The flagged regex is the second literal. readRegexFromFile calls extractRegexLiteralFromSource(content, line, undefined, abs), which returns the first literal on the line (/hr/). Because /hr/ differs from the original source, it was reported as the "rewrite", and the Witness timed /hr/ instead of the real rewrite. Two pull requests carried fake "after" timings.

Required behaviour:
1. Add an optional parameter originalContent: string | null to readRegexFromFile. The caller already has originalContent; pass it.
2. When originalContent is given: list all regex literals on the flagged line in the original content and in the updated content, in source order (use the TypeScript AST the same way extractRegexLiteralFromSource does, or reuse it through a small exported helper in src/agents/index.ts that returns all literals on a line). Find the index k of the first literal in the original whose pattern equals originalSource.
   - If the updated line has the same number of literals, take the literal at index k. If its pattern equals originalSource, return the error "Tirion did not change the flagged regex". Otherwise return it as newSource/newFlags.
   - If k is not found, or the counts differ, fall back to the current behaviour.
3. When originalContent is null, keep the current behaviour exactly.
4. Do not add any regex with nested or overlapping quantifiers.

Tests (add to src/fixer/tirion.test.ts, node:test, AAA style):
- original line `x.replace(/hr/g, /(a+)+$/)`, updated line `x.replace(/hr/g, /a+$/)`, originalSource `(a+)+$`: returns newSource `a+$`.
- same original, updated unchanged: returns the error "Tirion did not change the flagged regex".
- a line with a single literal keeps working as before.
- originalContent null: behaviour unchanged (first literal).
- existing tests still pass.

Verification you must run before finishing: `npx tsc --noEmit` (0 errors) and `npm test` (all pass). Report the test count.
Do not touch runs/, docs/, README.md or any other file. Do not commit.
