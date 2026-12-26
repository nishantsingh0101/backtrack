In src/report/evidence.ts, SITE_LINKS.prs points to https://github.com/pulls?q=... which redirects signed-out visitors to the GitHub login page. Replace its value with the public search URL that works without signing in:
https://github.com/search?q=author%3Anishantsingh0101+is%3Apr+%22Backtrack+case%22&type=pullrequests
Change nothing else. If a test asserts the old URL, update it to the new one. Run `npx tsc --noEmit` and `npm test`; both must pass with 0 failures. Do not commit.
