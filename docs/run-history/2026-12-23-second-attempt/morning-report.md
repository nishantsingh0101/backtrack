# Regex Autopsy: 2026-12-23

Night shift stopped: 0 merged with proof before the error, 1 still need you.

- Status: ERROR
- Started: 2026-12-23 09:13:13.145 UTC
- Shift length: 0 hours
- Counts: found 5, confirmed 5, merged 0, need you 1, not reproduced 0, failed 4

## Error

- Agent: runner
- Message: The argument 'args[9]' must be a string without null bytes. Received '<!-- backtrack:case=ae093a5aecbb -->\n' +
  '## Backtrack: regex safety fix\n' +
  '\n' +
  'Case: `ae093a5aecbb`\n' +
  'File:...
- Resume: `backtrack run --until 07:00`

## Needs you

### src/report/growth-curve.ts:34 (da24b398d13b)

- Repo: nishantsingh0101/backtrack
- Decision: needs-human
- Why: n/a
- Before: `0+$`
- After: `0+$`
- Equivalence: unprovable (not analyzed)
- Evidence: runs\2026-12-23\cases\da24b398d13b


## Failed

### src/fixer/tirion.ts:222 (eda4282d7079)

- Repo: nishantsingh0101/backtrack
- Decision: failed
- Why: attack not fixed; equivalence verdict is unprovable; tests failed; SonarQube quality gate missing
- Before: `(?:modified|changed|edited|updated|wrote)\s*:?\s+([A-Za-z0-9_./\\-]+\.[A-Za-z0-9]+)`
- After: `(?:modified|changed|edited|updated|wrote)(?:\s*:\s+|\s+)([A-Za-z0-9_.`
- Evidence: runs\2026-12-23\cases\eda4282d7079

### src/fixer/tirion.ts:223 (38648345add7)

- Repo: nishantsingh0101/backtrack
- Decision: failed
- Why: Tirion did not produce a fix (on: incomplete after 10m 00s, 17 tool calls, 3 failed, 2 files, cheaperinference/glyph-cluster, 283,162 input and 25,452 output tokens, $0.00, session sess_0369eaf76c858846 warning: stopped early beca)
- Before: `file\s*:?\s+([A-Za-z0-9_./\\-]+\.[A-Za-z0-9]+)`
- After: `file\s*:?\s+([A-Za-z0-9_./\\-]+\.[A-Za-z0-9]+)`
- Evidence: runs\2026-12-23\cases\38648345add7

### src/fixer/tirion.ts:237 (ae093a5aecbb)

- Repo: nishantsingh0101/backtrack
- Decision: failed
- Why: The argument 'args[9]' must be a string without null bytes. Received '<!-- backtrack:case=ae093a5aecbb -->\n' +
  '## Backtrack: regex safety fix\n' +
  '\n' +
  'Case: `ae093a5aecbb`\n' +
  'File:...
- Before: `\/+$`
- After: `\\`
- Evidence: runs\2026-12-23\cases\ae093a5aecbb

### src/report/freeze-meter.ts:52 (a6f781f734b9)

- Repo: nishantsingh0101/backtrack
- Decision: failed
- Why: attack not fixed; equivalence verdict is unprovable; tests failed; SonarQube quality gate missing
- Before: `0+$`
- After: `(?=(0+$))\1`
- Evidence: runs\2026-12-23\cases\a6f781f734b9


## Merged with proof

No merges this night.

## What went wrong

- 2026-12-23 09:42:04.896 UTC [failure] (case 38648345add7) Tirion did not produce a fix (on: incomplete after 10m 00s, 17 tool calls, 3 failed, 2 files, cheaperinference/glyph-cluster, 283,162 input and 25,452 output tokens, $0.00, session sess_0369eaf76c858846 warning: stopped early beca)
- 2026-12-23 09:54:17.958 UTC [failure] (case ae093a5aecbb) The argument 'args[9]' must be a string without null bytes. Received '<!-- backtrack:case=ae093a5aecbb -->\n' +
  '## Backtrack: regex safety fix\n' +
  '\n' +
  'Case: `ae093a5aecbb`\n' +
  'File:...

## Crash and resume

No crashes, no resumes.

## Numbers

- Shift length: 0 hours
- Cases found: 5
- Confirmed: 5
- Merged: 0
- Need you: 1
- Not reproduced: 0
- Failed: 4
- Cost: n/a
