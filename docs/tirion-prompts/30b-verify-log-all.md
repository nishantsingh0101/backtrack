Small fix in src/cli.ts, function verifyLogCommand, the `--all` branch:
1. The runs folder must be the path given after --all (any argv entry after the command that is not a flag), else path.join(process.cwd(), 'runs'). Today it wrongly uses process.cwd() and ignores the argument, so `verify-log --all D:/x/runs` finds nothing.
2. Return exit code 1 if any night is BROKEN (today it always returns 0).
3. If no runs/*/events.jsonl exists, print `No events.jsonl found under <dir>` and return 1.
4. The single-file form must still work: `verify-log <file>`.
Add tests in src/run/log.test.ts or a new src/run/verify-log.test.ts that run the CLI from source the same way the existing CLI tests do: (a) --all with a temp runs dir holding two nights, one intact and one tampered: output has one line per night and exit code is 1; (b) --all with an empty dir: exit 1 and the "No events.jsonl found" message.
Run `npx tsc --noEmit` and `npm test`; both must pass. Do not edit other files. Do not commit.
