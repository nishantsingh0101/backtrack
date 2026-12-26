Add the missing link to the Tirion and Omega page on the website's home page.

The night pages' header nav (src/report/render.ts, the nav that contains "Latest night", "Archive", "Tirion and Omega", "About") already links tirion-omega.html, but the home page (index.html) uses renderSiteMasthead, whose nav has "Last night", "Archive", "How it works", "GitHub" and no link to it. In renderSiteMasthead add `<a href="./tirion-omega.html">Tirion and Omega</a>` right after the Archive link, matching the existing link markup there. Add a test that renderIndexHtml(sampleReport) contains href="./tirion-omega.html".
Run `npx tsc --noEmit` and `npm test`; both must pass with 0 failures. Do not edit other files, README.md, docs/ or runs/. Do not commit.
