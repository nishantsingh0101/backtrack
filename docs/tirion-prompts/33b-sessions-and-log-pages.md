Task: two new website pages: "Tirion and Omega" (every Tirion session and every Omega journal event, across all nights) and a log viewer per night. New module, small wiring in src/report/site.ts.

Data on disk for each night folder runs/<night>/:
- cases/<caseId>/tirion-result.json: { caseId, ok, outcome, exitCode, sessionId, attempts, attemptRecords: [{ attempt, ok, outcome, exitCode, sessionId, changedFiles, newSource, error }] }. The `error` text often contains Tirion's summary like "incomplete after 14m 06s, 22 tool calls, 3 failed, 1 file, cheaperinference/glyph-cluster, 374,859 input and 32,310 output tokens"; newer attempt records may also have a `model` field.
- journal/<caseId>.jsonl: Omega durable task journal records, one JSON per line, with stepId, status (started, completed, failed...), createdAt, metadata.claim.
- events.jsonl: lines with event names such as NIGHT_START, RESUMED, CLAIM_WAIT, REFIX, MODEL_SWITCH, NIGHT_END (newer lines also have seq/hash/prev).
- night.log: plain text lines "ISO-time MESSAGE key=value ...".

Create src/report/sessions.ts:
1. collectSessions(runsDir): for every night and case, one row per attempt record: night, caseId, attempt, model (the `model` field, else parse it from the error text: the token that contains a "/" and no spaces among the comma-separated parts; else "-"), outcome, duration (parse "after 14m 06s" or "in 26s" when present, else "-"), toolCalls (parse "N tool calls"), sessionId. Parsing uses indexOf/split only, no regex with nested quantifiers.
2. collectOmegaEvents(runsDir): from events.jsonl and the journals: per night, counts of RESUMED, CLAIM_WAIT, REFIX, MODEL_SWITCH events and the list of those events (time, case, detail); per night, steps completed per stepId from the journals.
3. renderTirionOmegaPage(sessions, events): page site/tirion-omega.html with: a summary line (sessions, models used with counts, outcomes with counts), a table of sessions (filter by model and outcome with chips, like the case table), and an "Omega journal" section: per night, a small table of steps completed (prosecute, fix, witness, pr, gate, report) and the list of resume / claim-wait / refix / model-switch events. Link each caseId to cases/<id>.html.
4. renderLogPage(night, logText, verify: { status: string } | null): page site/nights/<night>-log.html showing night.log in a <pre> with a text filter input and chips for NIGHT_START, FIX_FAILED, PR_READY, RESUMED, REFIX, MODEL_SWITCH, NIGHT_END (inline vanilla JS toggling lines; all lines visible without JS). Show the hash-chain status at the top using verifyLogFile from src/run/verify-log.ts when it exists in this branch; if that module is not present, skip the status line.
5. Wiring in site.ts: write tirion-omega.html and nights/<night>-log.html for every night; add "Tirion and Omega" to the site nav (wherever the nav links Last night / Archive / How it works are built) and a "Full log" link on each night page. Keep all existing pages and URLs.

Use the existing theme.css look (dark, same fonts) and escape every value. Tests (src/report/sessions.test.ts): parse model, duration and tool calls from the sample error text above; collectSessions on a temp runs dir with two cases; the log page escapes HTML and contains every line; writeSite writes tirion-omega.html.

Run `npx tsc --noEmit` and `npm test`; both must pass. Do not edit README.md, docs/ or runs/. Do not commit.
