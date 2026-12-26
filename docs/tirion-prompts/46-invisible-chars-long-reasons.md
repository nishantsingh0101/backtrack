Two readability fixes for the website case pages. Never run git stash, checkout, reset or restore. Do not commit.

1. Invisible characters in counterexamples. The Witness stores example strings such as "\u0000[[]" and "\u0001[[]" in reportCase.equivalence.examples. The case page prints them raw, so browsers show empty boxes. Add to src/util/strings.ts an exported function `showInvisible(s: string): string` that returns a readable form without using any regex:
   - a backslash becomes two backslashes;
   - code points 0x00 to 0x1F and 0x7F to 0x9F become `\xNN` (two upper-case hex digits), except tab `\t`, newline `\n`, carriage return `\r`;
   - U+200B to U+200F, U+2028, U+2029 and U+FEFF become `\uNNNN` (four upper-case hex digits);
   - every other character is unchanged;
   - the empty string becomes `(empty string)`.
   Use it in src/report/render.ts everywhere equivalence.examples are printed (around line 1158 inside the example-chip list, around line 1661 "Example inputs that changed", and around line 1916 in the Markdown morning report). In the HTML places, call esc(showInvisible(e)) so HTML escaping still happens after.

2. Long decision reasons. In src/report/render.ts the case page prints "Decision: <status> - <reason>" (find where the decision reason is rendered on the case page). Some reasons are a long raw tool message (several hundred characters of pre-commit hook output). Add a small exported helper in render.ts, `renderReason(reason: string): string`: if reason.length <= 160 return esc(reason); otherwise return esc(first 160 characters, trimmed) + "... " followed by `<details class="reason-full"><summary>Full message</summary><pre>` + esc(reason) + `</pre></details>`. Use it for the case page decision reason. Add to src/report/theme.css: `.reason-full summary { cursor: pointer; color: var(--accent); }` and `.reason-full pre { white-space: pre-wrap; word-break: break-word; font-size: 0.85em; background: var(--panel-2); padding: 12px; border-radius: 6px; }`.

Tests (add to src/util/strings.test.ts and the existing render test file):
- showInvisible("\u0000[[]") === "\\x00[[]", showInvisible("a\\b") === "a\\\\b", showInvisible("\u200B") === "\\u200B", showInvisible("") === "(empty string)", showInvisible("\t") === "\t", showInvisible("abc") === "abc";
- a rendered case page whose examples include "\u0001x" contains `\x01x` and no raw U+0001 character;
- renderReason with a 300-character reason contains `<details class="reason-full">` and the full text; with a 20-character reason it does not contain `<details`.

Run `npx tsc --noEmit` and `npm test`; both must pass with 0 failures.
