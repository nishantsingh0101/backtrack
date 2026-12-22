# Task 03 — SonarQube Cloud + git/GitHub clients
src/sonar/client.ts (fetch, token from SONAR_TOKEN):
- `issues(projectKey, rules[], branch?)` paginated api/issues/search (statuses OPEN,CONFIRMED,REOPENED).
- `gate(projectKey, {branch?|pullRequest?})` api/qualitygates/project_status -> OK|ERROR|NONE.
- `waitForAnalysis(projectKey, pullRequest, timeoutMs)` poll api/ce/component / project_pull_requests until the
  PR has an analysis newer than the push; exponential backoff; return gate.
src/git/client.ts (child_process git + gh CLI):
- `clone/fetch`, `worktree(caseId)`, `commit(paths, message)`, `push(branch)`,
- `openPr(head, title, body)` **idempotent**: if a PR for head exists, return it; `merge(pr)` squash;
  `label(pr, 'needs-human')`, `comment(pr, body)` idempotent by a hidden marker `<!-- backtrack:<key> -->`.
Unit-test the idempotency logic with a fake runner. No network in tests.
