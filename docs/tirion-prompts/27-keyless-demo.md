Task: a keyless 2-minute demo that a judge can run with only Node and git, and make failures loud.

Problem found by a real try: in a fresh folder, `node dist/cli.js drill --simulate --config <copy of backtrack.config.example.json>` prints nothing and exits 0. Its night.log says `NIGHT_ERROR error=git fetch origin failed: fatal: not a git repository`. Simulate mode still needs a real target checkout, and the drill does not report the child's failure.

Read first: src/cli.ts (runCommand, the drill command, killProcessTree), src/run/night.ts (isSimulateMode paths, getTargetGit/ensureTarget, scoutAllTargets simulate case), src/run/drill.test.ts, backtrack.config.example.json, package.json.

Required:
1. New command `backtrack demo` (src/cli.ts, logic in a new src/run/demo.ts) that needs no keys, no network, no Tirion, no gh, no SonarQube:
   - creates a temp folder (os.tmpdir(), prefix `backtrack-demo-`);
   - inside it creates a bare git repo `origin.git` and a working clone `target/` on branch `main` with one commit containing `src/target.ts` holding `export const re = /(a+)+$/;` and a `package.json`; push it to origin so `git fetch origin` works;
   - writes `backtrack.config.json` there with one target: repo `demo/target`, branch `main`, sonarProjectKey `demo`, localPath `<abs target>`, no testCmd;
   - runs the same pull-the-plug drill as `drill --simulate` with that config and cwd = the temp folder: start the night in a child process, kill it during the witness step (existing DRILL logic), start it again, and check the case finished once;
   - prints a short, plain summary to stdout: each phase with a timestamp (started, killed during witness, restarted, resumed at step X, finished), the case verdict, the path to `runs/<night>/night.log`, `events.jsonl` and `morning-report.html`, and finally `DEMO PASSED` or `DEMO FAILED: <reason>`;
   - exit code 0 only on DEMO PASSED, else 1.
   - `--keep` keeps the temp folder; otherwise print its path and leave it (do not delete by default, so the judge can open the report). No deletion of anything outside that temp folder.
2. Loud failures: in the drill command and in runCommand, if the night throws or a child exits non-zero, print the error message to stderr and return a non-zero exit code. A NIGHT_ERROR must never end with exit 0.
3. Add npm script `"demo": "npm run build && node dist/cli.js demo"` to package.json.
4. Add `demo` to the usage text.
5. Works on Windows and Linux (use the existing resolveBin for git and taskkill, path.join everywhere).

Tests (node:test, AAA):
- src/run/demo.test.ts: calling the demo setup function creates origin.git and target with the commit, and a config whose localPath exists; `git -C target fetch origin` succeeds.
- an end-to-end test that runs `backtrack demo` from source (the same way existing CLI tests run the CLI from source) and asserts exit code 0 and stdout containing `DEMO PASSED` and `RESUMED`; allow up to 120 s.
- a test that `run --simulate` with a config whose localPath is not a git repo exits non-zero and prints the error to stderr.

Run `npx tsc --noEmit` (0 errors) and `npm test` (all pass), then `npm run demo` once and paste its output in your final answer. Do not touch runs/, docs/, README.md. Do not commit.
