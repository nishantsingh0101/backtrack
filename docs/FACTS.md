# Verified facts (use these exact wordings in README and video)

Each fact was checked on 2026-12-22. Re-check numbers that move (advisory counts) on the day of recording.

| Claim | Exact figure | Source |
|---|---|---|
| Cloudflare global outage caused by one regex | 2 July 2019, ~27 minutes, a WAF rule regex backtracked and exhausted CPU worldwide | https://blog.cloudflare.com/details-of-the-cloudflare-outage-on-july-2-2019 |
| Stack Overflow outage caused by a regex | 20 July 2016, 34 minutes, a whitespace-trimming regex on a malformed post | https://adtmag.com/Blogs/Dev-Watch/2016/07/stack-overflow-crash.aspx |
| ReDoS advisories in 2026 | **163** reviewed advisories published in 2026 (CWE-1333), vs 51 in 2025 | GitHub Advisory Database, query `cwes=1333`, all ecosystems, as of 2026-12-22 |
| Total reviewed ReDoS advisories | 445 across 8 ecosystems; 237 rated high | same |
| Packages hit in 2026 | axios, joi, nodemailer, minimatch, picomatch, path-to-regexp, node-forge, vLLM, Open WebUI, GitPython | same |
| SonarQube rates it CRITICAL | `javascript:S5852` "Regular expressions should not cause catastrophic backtracking" – CRITICAL (also TypeScript, Python, Java); `javascript:S8786` non-linear backtracking – MAJOR | SonarQube Cloud rules API |
| Opening demo regex | zod CVE-2023-4316: email regex, a 34-character input took >5 s; the fixed regex 0.21 ms on the same input | Backtrack backtest (scripts in Documents/backtrack-verification) |
| Still in today's code | 101 regexes that take >=100 ms on a crafted input in the latest versions of 15 of 25 popular npm packages (marked, dayjs, moment, ua-parser-js, jsdom, joi, nodemailer...) | same backtest, `volume.json` |
| Proof is possible but not universal | of 97 real maintainer fixes, 21% provably equivalent, 44% deliberately change behaviour, 35% unprovable | same backtest |

Wording rules: say "reviewed advisories in the GitHub Advisory Database", say "so far in 2026", never "exploitable in
every package" (exploitability depends on who controls the input).
