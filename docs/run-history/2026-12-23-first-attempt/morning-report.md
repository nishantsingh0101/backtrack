# Regex Autopsy: 2026-12-23

Night shift stopped: 0 merged with proof before the error, 1 still need you.

- Status: ERROR
- Started: 2026-12-23 07:41:52.389 UTC
- Shift length: 0 hours
- Counts: found 9, confirmed 9, merged 0, need you 1, not reproduced 0, failed 8

## Error

- Agent: runner
- Message: gh pr edit label failed: 'needs-human' not found
- Resume: `backtrack run --until 07:00`

## Needs you

### src/report/report.test.ts:71 (eb72f942f31b)

- Repo: nishantsingh0101/backtrack
- Decision: needs-human
- Why: n/a
- Before: `<svg[^>]*class="growth-curve"`
- After: `<svg[^>]*class="growth-curve"`
- Equivalence: unprovable (not analyzed)
- Evidence: runs\2026-12-23\cases\eb72f942f31b


## Failed

### src/fixer/tirion.ts:222 (eda4282d7079)

- Repo: nishantsingh0101/backtrack
- Decision: failed
- Why: attack not fixed; SonarQube quality gate missing
- Before: `(?:modified|changed|edited|updated|wrote)\s*:?\s+([A-Za-z0-9_./\\-]+\.[A-Za-z0-9]+)`
- After: `(?:modified|changed|edited|updated|wrote)\s*:?\s+([A-Za-z0-9_./\\-]+\.[A-Za-z0-9]+)`
- Evidence: runs\2026-12-23\cases\eda4282d7079

### src/fixer/tirion.ts:223 (38648345add7)

- Repo: nishantsingh0101/backtrack
- Decision: failed
- Why: attack not fixed; equivalence verdict is unprovable; tests failed; SonarQube quality gate missing
- Before: `file\s*:?\s+([A-Za-z0-9_./\\-]+\.[A-Za-z0-9]+)`
- After: `file(?:\s+|\s*:\s+)([A-Za-z0-9_.`
- Evidence: runs\2026-12-23\cases\38648345add7

### src/fixer/tirion.ts:237 (ae093a5aecbb)

- Repo: nishantsingh0101/backtrack
- Decision: failed
- Why: attack not fixed; tests failed; SonarQube quality gate missing
- Before: `\/+$`
- After: `\/+$`
- Evidence: runs\2026-12-23\cases\ae093a5aecbb

### src/report/freeze-meter.ts:52 (a6f781f734b9)

- Repo: nishantsingh0101/backtrack
- Decision: failed
- Why: attack not fixed; tests failed; SonarQube quality gate missing
- Before: `0+$`
- After: `0+$`
- Evidence: runs\2026-12-23\cases\a6f781f734b9

### src/report/growth-curve.ts:34 (da24b398d13b)

- Repo: nishantsingh0101/backtrack
- Decision: failed
- Why: attack not fixed; tests failed; SonarQube quality gate missing
- Before: `0+$`
- After: `0+$`
- Evidence: runs\2026-12-23\cases\da24b398d13b

### src/report/render.ts:81 (b3a7b95ccdb6)

- Repo: nishantsingh0101/backtrack
- Decision: failed
- Why: attack not fixed; tests failed; SonarQube quality gate missing
- Before: `0+$`
- After: `0+$`
- Evidence: runs\2026-12-23\cases\b3a7b95ccdb6

### examples/demo-signup/src/validate-email.mjs:3 (3fe91c408996)

- Repo: nishantsingh0101/backtrack
- Decision: failed
- Why: gh pr edit label failed: 'needs-human' not found
- Before: `^([A-Z0-9_+-]+\.?)*[A-Z0-9_+-]@([A-Z0-9][A-Z0-9\-]*\.)+[A-Z]{2,}$`
- After: `^[A-Z0-9_+-]+(?:\.[A-Z0-9_+-]+)*@(?:[A-Z0-9][A-Z0-9\-]*\.)+[A-Z]{2,}$`
- PR: https://github.com/nishantsingh0101/backtrack/pull/1
- Evidence: runs\2026-12-23\cases\3fe91c408996

### src/report/report.test.ts:53 (9c762ab0eee0)

- Repo: nishantsingh0101/backtrack
- Decision: failed
- Why: attack not fixed; tests failed; SonarQube quality gate missing
- Before: `<svg[^>]*class="freeze-meter"`
- After: `<svg[^>]*class="freeze-meter"`
- Evidence: runs\2026-12-23\cases\9c762ab0eee0


## Merged with proof

No merges this night.

## What went wrong

- 2026-12-23 08:44:11.846 UTC [failure] (case 3fe91c408996) gh pr edit label failed: 'needs-human' not found

## Crash and resume

No crashes, no resumes.

## Numbers

- Shift length: 0 hours
- Cases found: 9
- Confirmed: 9
- Merged: 0
- Need you: 1
- Not reproduced: 0
- Failed: 8
- Cost: n/a
