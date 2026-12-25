Finish an almost complete change (the supervisor `backtrack night` and `backtrack status` are already written in src/run/supervisor.ts, src/run/status.ts and wired in src/cli.ts).

1. Bug in src/run/status.ts newestNightDir: it sorts names descending and then returns the LAST entry, which is the oldest night. Return the newest instead (entries[0] after the descending sort), and only consider folders that contain report.json. The failing test "status defaults to newest night folder" in src/run/status.test.ts is correct; make it pass without changing the test.
2. Check the original requirements and fill any gap, keeping changes small:
   - `backtrack night --until HH:MM [--config path] [--max-restarts N]` runs doctor first, fixes the night name once (local date) and passes it to each child through BACKTRACK_NIGHT, restarts the child after a non-zero exit or kill before the deadline (15 s delay, max 20 restarts by default), stops on exit 0 or after the deadline, logs SUPERVISOR_START / SUPERVISOR_RESTART attempt=N exitCode=X / SUPERVISOR_END to night.log and events.jsonl, and kills the child tree on Ctrl+C;
   - it keeps Windows awake with SetThreadExecutionState through a hidden powershell child (caffeinate on macOS, systemd-inhibit on Linux), and stops that helper on exit;
   - `run` writes runs/<night>/run.pid at start and removes it on clean exit, and status uses it for "run process alive";
   - package.json scripts "night" and "status" exist.
   Do not rewrite working code; only add what is missing, with a test for each addition.
Run `npx tsc --noEmit` and `npm test`; both must pass with 0 failures. Do not edit README.md, docs/ or runs/. Do not commit.
