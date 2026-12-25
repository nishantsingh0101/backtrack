Task: tamper-evident run logs: a hash chain in events.jsonl and a `backtrack verify-log` command that anyone can run.

Read first: src/run/log.ts (writeNightLog, writeEventJsonl), src/run/log.test.ts, src/cli.ts.

Required:
1. Every new line written by writeEventJsonl gets two extra fields: `seq` (1, 2, 3, ... per file) and `hash`, the SHA-256 hex (node:crypto) of `prevHash + "\n" + <the JSON of the event without the hash field, keys in the order written>`, where prevHash is the previous line's hash, or 64 zeros for the first line. Also add `prev` (the previous hash) so a reader can check each line alone.
   - Find the previous hash by reading the last line of the existing file (read only the tail, not the whole file, for big logs). If the existing file has older lines without a hash, start the chain at the first new line with prev = 64 zeros and seq continuing from the line count, and write a single `{ "event": "CHAIN_START" }` line first.
   - Writing stays synchronous and append-only, as today.
2. Each night.log line also gets a short suffix ` #<first 12 hex chars of the matching events.jsonl hash>` ONLY if this is simple to do without changing every caller; if not, leave night.log unchanged and say so.
3. `backtrack verify-log <path to events.jsonl>`: recomputes the chain and prints either `OK: N lines, chain intact, first <time>, last <time>` and exit 0, or `BROKEN at line N: <reason>` (hash mismatch, prev mismatch, seq gap, unparsable line) and exit 1. Lines before CHAIN_START are reported as "not chained: K lines" and do not fail the check.
4. `backtrack verify-log --all [runsDir]` checks every runs/*/events.jsonl and prints one line per night.
5. Add `verify-log` to usage and an npm script "verify-log": "node dist/cli.js verify-log --all".

Tests (node:test, AAA, temp dirs):
- write 5 events, verify OK;
- edit one character in line 3, verify reports BROKEN at line 3;
- delete line 2, verify reports BROKEN (prev or seq);
- a file with 3 old unchained lines then new events verifies OK and reports 3 not chained;
- reading the previous hash only reads the tail (test with a 2 MB file of old lines plus a new write: still correct).

Run `npx tsc --noEmit` (0 errors) and `npm test` (all pass) before finishing, and report the test count. Do not touch runs/, docs/, README.md. Do not commit.
