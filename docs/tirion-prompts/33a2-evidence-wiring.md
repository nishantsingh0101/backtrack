Wire the already written and tested module src/report/evidence.ts (exports renderJudgesBar(), renderKpiTiles(report), renderCaseTable(report, { casePageHref }), EVIDENCE_CSS) into the pages. Only three small insertions in src/report/render.ts plus an import:

1. Import { renderJudgesBar, renderKpiTiles, renderCaseTable, EVIDENCE_CSS } from "./evidence.js" at the top of src/report/render.ts.
2. In function pageShell, inside the <style> element, append ${EVIDENCE_CSS} after the existing styles so every page gets the CSS.
3. In renderReportBody (it ends with `return \`<main id="main">\n  ${header}\n  <div class="sheet-section" ...>`), insert `${renderJudgesBar()}` right after `${header}`, and inside `<div class="main-col">` insert `${renderKpiTiles(report)}${renderCaseTable(report, { casePageHref: (id) => caseHref(id) })}` right before `${sections.join("\n")}`. For caseHref: look at how this file already links a case to its case page (search for "cases/" in render.ts) and reuse exactly that href logic, so links work both on the website (nights/<night>.html -> ../cases/<id>.html) and wherever else this body is rendered.
4. In renderIndexHtml, insert `${renderJudgesBar()}` right after `${renderSiteMasthead(report, options)}`.

Then add a test in src/report/evidence.test.ts: renderNightReportHtml(sampleReport) contains the judges bar's "Demo video" link text and one <tr data-decision= row per case; renderIndexHtml contains "Demo video".
Run `npx tsc --noEmit` and `npm test`; both must pass with 0 failures. Do not change evidence.ts behaviour, README.md, docs/ or runs/. Do not commit.
