# Regex Autopsy: 2026-12-24

Night shift in progress: 13 dangerous regexes confirmed so far, 0 merged with proof, 2 need you.

Tonight's slowest regex took 2 s to say no.

- Status: IN PROGRESS
- Started: 2026-12-23 20:17:38.004 UTC
- Shift length: 0 hours
- Counts: found 19, confirmed 13, merged 0, need you 2, not reproduced 4, failed 11

## Needs you

### src/rules.ts:176 (5bc9375bc663)

- Repo: nishantsingh0101/marked
- Decision: needs-human
- Why: equivalence verdict is unprovable
- Before: ` {0,3}(?:`{3,}(?=[^`\n]*(?:\n|$))|~{3,})`
- After: `fences`
- Equivalence: unprovable (regex uses features not safely modelable for equivalence (lookaround, multiline anchors, or inner anchors))
- PR: https://github.com/nishantsingh0101/marked/pull/1
- Evidence: runs\2026-12-24\cases\5bc9375bc663

### src/rules.ts:179 (bfe7e7e7bd60)

- Repo: nishantsingh0101/marked
- Decision: needs-human
- Why: equivalence verdict is unprovable
- Before: ` {0,3}(?:(?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)`
- After: `hr`
- Equivalence: unprovable (regex uses features not safely modelable for equivalence (lookaround, multiline anchors, or inner anchors))
- PR: https://github.com/nishantsingh0101/marked/pull/2
- Evidence: runs\2026-12-24\cases\bfe7e7e7bd60


## Failed

### src/util/strings.test.ts:7 (db6cc2bb92bc)

- Repo: nishantsingh0101/backtrack
- Decision: failed
- Why: Tirion did not produce a fix (s, 7 failed, 3 files, cheaperinference/glyph-cluster, 505,840 input and 15,981 output tokens, $0.00, session sess_701f64fbf6058a6f warning: stopped early because the model did not produce a usable res)
- Before: `0+$`
- After: `0+$`
- Evidence: runs\2026-12-24\cases\db6cc2bb92bc

### src/util/strings.test.ts:11 (0145db6ea576)

- Repo: nishantsingh0101/backtrack
- Decision: failed
- Why: Tirion did not produce a fix (on: incomplete after 13m 37s, 16 tool calls, 4 failed, 2 files, cheaperinference/glyph-cluster, 288,187 input and 26,583 output tokens, $0.00, session sess_14b6e244113739da warning: stopped early beca)
- Before: `\/+$`
- After: `\/+$`
- Evidence: runs\2026-12-24\cases\0145db6ea576

### src/util/strings.test.ts:20 (46243f1c2753)

- Repo: nishantsingh0101/backtrack
- Decision: failed
- Why: Tirion did not produce a fix (timeout)
- Before: `0+$`
- After: `0+$`
- Evidence: runs\2026-12-24\cases\46243f1c2753

### src/util/strings.ts:3 (1db259f734c6)

- Repo: nishantsingh0101/backtrack
- Decision: failed
- Why: Tirion did not produce a fix (Tirion did not change the flagged regex)
- Before: `0+$`
- After: `0+$`
- Evidence: runs\2026-12-24\cases\1db259f734c6

### src/agents/index.ts:124 (74d2e4ad12fc)

- Repo: nishantsingh0101/backtrack
- Decision: failed
- Why: Tirion did not produce a fix (timeout)
- Before: `\/((?:\\.|[^\/\n])+)\/([dgimsuvy]*)`
- After: `\/((?:\\.|[^\/\n])+)\/([dgimsuvy]*)`
- Evidence: runs\2026-12-24\cases\74d2e4ad12fc

### src/agents/index.ts:404 (caffcc513f7e)

- Repo: nishantsingh0101/backtrack
- Decision: failed
- Why: Tirion did not produce a fix (timeout)
- Before: `(^|[=(:\s,])\/((?:\\.|[^\/\n])+?)\/([dgimsuvy]*)`
- After: `(^|[=(:\s,])\/((?:\\.|[^\/\n])+?)\/([dgimsuvy]*)`
- Evidence: runs\2026-12-24\cases\caffcc513f7e

### src/agents/index.ts:427 (897d6e68817e)

- Repo: nishantsingh0101/backtrack
- Decision: failed
- Why: Tirion did not produce a fix (timeout)
- Before: `\bnew\s+RegExp\(\s*(['"`])((?:\\.|(?!\1).)*)\1\s*(?:,\s*(['"`])([dgimsuvy]*)\3\s*)?\)`
- After: `\bnew\s+RegExp\(\s*(['"`])((?:\\.|(?!\1).)*)\1\s*(?:,\s*(['"`])([dgimsuvy]*)\3\s*)?\)`
- Evidence: runs\2026-12-24\cases\897d6e68817e

### src/agents/index.ts:497 (fe58c26a2008)

- Repo: nishantsingh0101/backtrack
- Decision: failed
- Why: Tirion did not produce a fix (timeout)
- Before: `\/((?:\\.|[^\/\n])+?)\/([dgimsuvy]*)`
- After: `\/((?:\\.|[^\/\n])+?)\/([dgimsuvy]*)`
- Evidence: runs\2026-12-24\cases\fe58c26a2008

### src/rules.ts:599 (0cfc552c7826)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: Tirion did not produce a fix (c99ad8b error: provider request failed: Google rejected request (INVALID_ARGUMENT): Function call is missing a thought_signature in functionCall parts. This is required for tools to work correctly, an)
- Before: `[a-zA-Z0-9-_]+(?:\.[a-zA-Z0-9-_]*[a-zA-Z0-9])+(?![\w-])`
- After: `[a-zA-Z0-9-_]+(?:\.[a-zA-Z0-9-_]*[a-zA-Z0-9])+(?![\w-])`
- Evidence: runs\2026-12-24\cases\0cfc552c7826

### src/rules.ts:600 (b5f0d61fdc79)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: Tirion did not produce a fix (Tirion made no detectable file changes)
- Before: `[A-Za-z0-9._+-]+@domain`
- After: `[A-Za-z0-9._+-]+@domain`
- Evidence: runs\2026-12-24\cases\b5f0d61fdc79

### src/rules.ts:259 (a0183234e8ae)

- Repo: nishantsingh0101/marked
- Decision: failed
- Why: attack not fixed; equivalence verdict is unprovable; SonarQube quality gate missing
- Before: `[ \t]*(?:\n|$)| {4}`
- After: `[ \t]+(?:\n|$)| {4}|^$`
- Evidence: runs\2026-12-24\cases\a0183234e8ae


## Merged with proof

No merges this night.

## The night's worst regex

A 50000-character input froze case db6cc2bb92bc for > 2 s, not fixed yet.

## What went wrong

- 2026-12-23 20:45:59.263 UTC [failure] (case db6cc2bb92bc) Tirion did not produce a fix (s, 7 failed, 3 files, cheaperinference/glyph-cluster, 505,840 input and 15,981 output tokens, $0.00, session sess_701f64fbf6058a6f warning: stopped early because the model did not produce a usable res)
- 2026-12-23 21:13:52.272 UTC [failure] (case 0145db6ea576) Tirion did not produce a fix (on: incomplete after 13m 37s, 16 tool calls, 4 failed, 2 files, cheaperinference/glyph-cluster, 288,187 input and 26,583 output tokens, $0.00, session sess_14b6e244113739da warning: stopped early beca)
- 2026-12-23 21:40:57.976 UTC [failure] (case 46243f1c2753) Tirion did not produce a fix (timeout)
- 2026-12-23 22:07:29.427 UTC [failure] (case 1db259f734c6) Tirion did not produce a fix (Tirion did not change the flagged regex)
- 2026-12-23 23:00:06.757 UTC [failure] (case 74d2e4ad12fc) Tirion did not produce a fix (timeout)
- 2026-12-23 23:15:41.724 UTC [failure] (case caffcc513f7e) Tirion did not produce a fix (timeout)
- 2026-12-23 23:31:17.434 UTC [failure] (case 897d6e68817e) Tirion did not produce a fix (timeout)
- 2026-12-24 00:02:00.279 UTC [failure] (case fe58c26a2008) Tirion did not produce a fix (timeout)
- 2026-12-24 08:22:33.756 UTC [failure] (case 0cfc552c7826) Tirion did not produce a fix (c99ad8b error: provider request failed: Google rejected request (INVALID_ARGUMENT): Function call is missing a thought_signature in functionCall parts. This is required for tools to work correctly, an)
- 2026-12-24 08:46:04.135 UTC [failure] (case b5f0d61fdc79) Tirion did not produce a fix (Tirion made no detectable file changes)

## Crash and resume

No crashes, no resumes.

## Numbers

- Shift length: 0 hours
- Cases found: 19
- Confirmed: 13
- Merged: 0
- Need you: 2
- Not reproduced: 4
- Failed: 11
- Cost: n/a
