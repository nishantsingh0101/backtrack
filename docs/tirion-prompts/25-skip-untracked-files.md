Task: the Scout must skip SonarQube issues in files that git does not track.

File: src/agents/index.ts, function scout (around line 463), part 1 "Sonar issues". Only change this part, small helpers next to it, and its tests.

Problem: on a real run SonarQube reported regex issues in marked's built bundles lib/marked.esm.js and lib/marked.umd.js. The lib folder is in .gitignore, so these files are build output and not in git. Each such case still got a full Tirion attempt (up to 15 minutes) and then failed when the Fixer desk ran `git checkout -- lib/marked.esm.js` ("pathspec did not match any file(s) known to git"). 13 cases were wasted this way.

Required behaviour:
1. Before the issue loop, get the set of tracked files once per target: run `git ls-files -z` in target.localPath with spawnSync, using resolveBin("git") from src/util (the same way other child processes are started by absolute path in this repo). Split on "\0" and normalize to forward slashes.
2. In the loop, if that set was obtained and the issue's file (normalized to forward slashes, relative to localPath) is not in it, skip the issue.
3. If git fails (not a repository, git missing, non-zero exit), do not skip anything: keep the current behaviour.
4. Part 2 of scout (the local regex scan) must not change.
5. Do not add any regex with nested or overlapping quantifiers. Prefer plain string methods.

Tests (add to src/agents/index.test.ts, node:test, AAA style):
- temp git repo (git init, a tracked src/a.ts containing `const r = /^(a+)+$/;`, committed; an untracked lib/b.js with the same literal listed in .gitignore). A fake sonar returning one issue for src/a.ts and one for lib/b.js: scout returns the src/a.ts case and not the lib/b.js case.
- temp directory that is not a git repository: an issue for a file in it is still returned.
- existing scout tests still pass.

Verification you must run before finishing: `npx tsc --noEmit` (0 errors) and `npm test` (all pass). Report the test count.
Do not touch runs/, docs/, README.md or any other file. Do not commit.
