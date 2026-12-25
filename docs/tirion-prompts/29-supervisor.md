Task: a built-in supervisor (`backtrack night`) and a live `backtrack status`, so a night runs with nobody touching it, on Windows and Linux.

Today the night needs outside PowerShell scripts to keep the PC awake, and a crash (for example the heap out-of-memory on 23 Dec) needs a person to start it again.

Read first: src/cli.ts (commands, runCommand, killProcessTree, resolveBin usage), src/run/night.ts (runNight, NIGHT_START/NIGHT_END/NIGHT_STOP, BACKTRACK_NIGHT env, deadline from --until), src/run/journal.ts, src/util/bin.ts.

Required:
1. `backtrack night --until HH:MM [--config path] [--max-restarts N]` in a new src/run/supervisor.ts:
   - runs the doctor checks first (reuse the existing doctor logic) and stops with a clear message if one fails;
   - fixes the night name once at start (local date, YYYY-MM-DD, of the start time) and passes it to every child through BACKTRACK_NIGHT, so a restart after midnight continues the same night folder;
   - starts `node dist/cli.js run --until HH:MM --config ...` (same node binary: process.execPath) as a child process, with stdout/stderr appended to runs/<night>/supervisor.out.log;
   - if the child exits non-zero or is killed before the deadline, waits RESTART_DELAY_MS = 15 s and starts it again; the Omega journal resumes the night. Max restarts default 20 (named constant), then stop with a clear message;
   - when the child exits 0, or the deadline has passed, stop;
   - writes SUPERVISOR_START, SUPERVISOR_RESTART attempt=N exitCode=X, SUPERVISOR_END lines to runs/<night>/night.log via the existing log helper, and matching events.jsonl events;
   - on Ctrl+C or SIGTERM, kills the child tree (existing killProcessTree) and exits.
2. Keep the machine awake while the supervisor runs, with no settings changed:
   - Windows: spawn a hidden `powershell -NoProfile -Command` child that calls SetThreadExecutionState(0x80000003) every 50 s through Add-Type, and kill it on exit;
   - macOS: `caffeinate -i -w <supervisor pid>`;
   - Linux: `systemd-inhibit --what=idle:sleep --why=backtrack sleep infinity` if systemd-inhibit exists, else log that it could not.
   Resolve binaries with resolveBin. If none is available, log a warning and continue.
3. `backtrack status [--night YYYY-MM-DD]` (default: newest folder in runs/): prints, from report.json and the tail of night.log, safe to call while a night runs:
   night, started at, whether the run process is alive (from a pid file runs/<night>/run.pid that `run` writes at start and removes at clean exit), cases done / total, counts (found, confirmed, fixed, merged, failed, needs you), the case in progress and its current step, the last 5 log lines.
4. npm scripts: "night": "npm run build && node dist/cli.js night", "status": "node dist/cli.js status". Add both commands to the usage text.

Tests (node:test, AAA, with an injected spawn function and fake clock so no real processes or waiting):
- the supervisor restarts after a non-zero exit and passes the same BACKTRACK_NIGHT each time;
- it stops after max restarts;
- it does not restart after exit 0 or after the deadline;
- the night name is fixed at start and unchanged across a fake midnight;
- status reads a sample runs/<night>/ folder (create one in a temp dir) and prints counts and the in-progress case.

Run `npx tsc --noEmit` (0 errors) and `npm test` (all pass) before finishing, and report the test count. Do not touch runs/, docs/, README.md. Do not commit.
