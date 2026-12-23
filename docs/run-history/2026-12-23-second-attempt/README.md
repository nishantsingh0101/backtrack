# Second official run, stopped after 1 h 10 min (23 Dec 2026, 14:43 to 15:53 IST)

The fix from the first attempt worked: Tirion was no longer cancelled by its own permission requests, and it
rewrote regexes. This run then found four more real problems, all fixed before the next run:

1. The target clone of this repository had no `node_modules`, so the Witness could not run the tests and Tirion's
   own final build check failed. Fixed in the environment by linking the dependencies.
2. The fixer read Tirion's new regex back with a hand-written pattern that stopped at a `/` inside a character
   class, so the Witness tested a cut-off regex. Fixed in task 14: the fix is read back with the TypeScript
   compiler, only around the flagged line.
3. Tirion's evidence (`tirion-result.json`, task files) was written inside the case worktree and deleted with it.
   Fixed in task 14: it is copied into `runs/<night>/cases/<id>/`.
4. Removing a case worktree on Windows followed the `node_modules` junction and deleted shared packages, and a PR
   body with a NUL character crashed `gh pr create`. Fixed in task 15: links are removed without following them,
   and PR text goes through a body file with control characters escaped.
