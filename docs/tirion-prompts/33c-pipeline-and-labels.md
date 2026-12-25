Task: on each case page show the agent pipeline as a strip, and label nights in the archive.

Read src/report/site.ts and the case page part of src/report/render.ts (find where a case page body starts), and runs/<night>/journal/<caseId>.jsonl (Omega durable journal: one JSON per line with stepId and status).

1. New src/report/pipeline.ts: renderPipelineStrip(steps): six boxes in order Scout, Prosecutor (step prosecute), Fixer desk (fix), Witness (witness), Gatekeeper (pr and gate), Reporter (report). Each box shows the agent name, the step id, and a status: done (completed), failed, skipped, not reached. Status comes from the last journal record for that stepId; Scout is done when the case exists. Colours from theme.css variables; accessible text labels, not colour only. Also export readJournalSteps(journalPath) returning a map stepId -> last status (ignore unparsable lines).
2. Insert the strip at the top of every case page (one or two lines of wiring where the case page is built).
3. Archive (site/nights/index.html) and the night page header: label each night. A night whose name is "2026-12-23" is "Official run (submitted)". Any later night is "After the submission deadline". Put this rule in one exported function nightLabel(night: string). Keep the URL of every page unchanged.

Tests: readJournalSteps on a temp journal; renderPipelineStrip marks a failed fix and later steps "not reached"; nightLabel for 2026-12-23 and 2026-12-24; writeSite still writes nights/2026-12-23.html.

Run `npx tsc --noEmit` and `npm test`; both must pass. Do not edit README.md, docs/ or runs/. Do not commit.
