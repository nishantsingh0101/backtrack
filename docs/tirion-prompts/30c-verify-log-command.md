Task: add the `verify-log` command to src/cli.ts. The checking logic already exists in src/run/verify-log.ts (export verifyLogFile(filePath): VerifyResult with status 'ok' | 'broken', lines, chainedLines, unchainedLines, firstTime, lastTime, errorLine, errorReason). `verify-log` is already in the COMMANDS list and imported, but there is no handler, so it prints "not yet implemented".

Do only this, in src/cli.ts:
1. In getCommandOutcome add: `if (command === "verify-log") return { kind: "verify-log", exitCode: 0 };` and add `| { kind: "verify-log"; exitCode: number }` to the CommandOutcome type.
2. Add `"  verify-log [file | --all [runsDir]]   Check the hash chain of events.jsonl",` to usage().
3. Add `async function verifyLogCommand(argv: string[]): Promise<number>`:
   - with `--all`: runsDir = the first argv entry after index 2 that is not "--all", else path.join(process.cwd(), "runs"). For each sub folder (sorted) with events.jsonl, call verifyLogFile and print one line:
       broken:            `<night>: BROKEN at line <errorLine>: <errorReason>` (to stderr)
       chainedLines == 0: `<night>: NOT CHAINED: <lines> lines written before hash chaining, first <firstTime>, last <lastTime>`
       unchainedLines > 0: `<night>: OK: <lines> lines, chain intact (<chainedLines> chained, <unchainedLines> written before hash chaining), first <firstTime>, last <lastTime>`
       else:              `<night>: OK: <lines> lines, chain intact, first <firstTime>, last <lastTime>`
     If no folder has events.jsonl, print `No events.jsonl found under <dir>` to stderr and return 1. Return 1 if any night is BROKEN, else 0.
   - without `--all`: argv[3] is the file; missing file argument: print `Usage: backtrack verify-log <events.jsonl> | --all [runsDir]` to stderr and return 1. Print the same messages without the `<night>: ` prefix. Return 1 when broken.
4. In main(), add `case "verify-log": process.exitCode = await verifyLogCommand(argv); return;`
5. Make sure `import fs` and `import path` exist at the top (add if missing).

Do not change any other function. Keep the existing tests passing; src/run/verify-log.test.ts may test the CLI: make those tests pass. Run `npx tsc --noEmit` and `npm test`; both must pass. Then run `npm run build` and `node dist/cli.js verify-log --all D:/backtrack/runs` and paste the output. Do not commit.
