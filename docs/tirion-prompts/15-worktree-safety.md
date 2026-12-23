# Task 15: worktree cleanup must never delete shared dependencies; PR text must be safe (second official run)

Read AGENTS.md, src/git/client.ts, src/run/night.ts (ensureWorktreeDependencies and the cleanup), src/fixer/tirion.ts
and src/fixer/tirion.test.ts first.

## What went wrong (real evidence)
1. Data loss: each case worktree links `node_modules` to the target clone's `node_modules` with a directory junction.
   After the case, `git worktree remove --force` deleted the worktree recursively and followed the junction on
   Windows, so it deleted the real packages in the shared `node_modules` (only 8 of 19 packages were left).
2. `ensureWorktreeDependencies` failed with `EPERM: operation not permitted, symlink` when the target clone's
   `node_modules` is itself a junction.
3. PR creation crashed: `The argument 'args[9]' must be a string without null bytes`. The PR body is passed on the
   command line and contained a NUL character from the Witness example strings.
4. The new test `readRegexFromFile returns error when the flagged line is unchanged, even if another line has a
   different regex` fails.

## Required changes
1. Before removing a worktree, remove the `node_modules` link inside it without following it: if
   `lstat(<wt>/node_modules)` is a symbolic link or junction, delete only the link (`fs.unlinkSync`, or
   `fs.rmdirSync` without recursive for a junction on Windows). Never pass `recursive` for a path that is a link.
   Do this in one helper used by every cleanup path (normal end, failure, and resume cleanup). Then run
   `git worktree remove --force`.
2. `ensureWorktreeDependencies`: link to `fs.realpathSync(<clone>/node_modules)`, so a junction never points at
   another junction.
3. Pass PR bodies and PR comments to `gh` with `--body-file <temp file>` instead of `--body`, and delete the temp
   file afterwards. In the text, render control characters in example strings as visible escapes (`\u0000`,
   `\t`, `\n`), so the PR shows them and nothing breaks.
4. Make the failing readRegexFromFile test pass, fixing the code if the code is wrong against
   docs/tirion-prompts/14-fixer-evidence.md, or the test if the test is wrong.
5. Tests (node:test): removing a temp worktree whose node_modules is a junction to a temp folder leaves that folder
   and its files intact; a PR body with a NUL character is written to a body file with `\u0000` visible; the
   realpath is used for the dependency link.

Rules: edit only src/. No em dashes, no emoji. Do not run npm install. Run `npx tsc --noEmit` and `npm test` and make
both pass. Short summary at the end.
