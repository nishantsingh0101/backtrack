Fix the model detection in src/report/sessions.ts (the Tirion and Omega page). Today it takes any comma-separated token that contains "/" as the model, so the page lists regexes, file paths and JSON fragments as models (for example `"url":"https://models.dev/api.json"`, `/0+(?=$)/`, `src/report/report.test.ts`).

New rule, in this order:
1. Use the attempt record's `model` field when it is a non-empty string.
2. Otherwise read Tirion's own summary line in the error text. It looks like:
   `tirion: incomplete after 14m 06s, 22 tool calls, 3 failed, 1 file, cheaperinference/glyph-cluster, 374,859 input and 32,310 output tokens, $0.00, session sess_...`
   Find the LAST occurrence of "tirion: " in the text, take the text after it up to the end of that line, split it on ", ", find the part that contains " input and " and " output tokens", and take the part right before it as the model. Accept it only if it matches /^[A-Za-z0-9._-]+\/[A-Za-z0-9._:\/-]+$/ (provider/model, no spaces, no quotes); otherwise "-".
3. Otherwise "-".
Apply the same summary-line rule for duration ("after 14m 06s" or "in 26s" inside that same summary line only) and tool calls ("N tool calls" inside that line only).

Tests in src/report/sessions.test.ts: the sample line above gives model cheaperinference/glyph-cluster, duration 14m 06s, 22 tool calls; a text that contains `"url":"https://models.dev/api.json"` and `src/report/report.test.ts` elsewhere but the same summary line still gives cheaperinference/glyph-cluster; a text with no summary line gives "-"; a record with model "nvidia/poolside/laguna-xs-2.1" uses that.
Run `npx tsc --noEmit` and `npm test`; both must pass with 0 failures. Do not edit other files, README.md, docs/ or runs/. Do not commit.
