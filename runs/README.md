# Run logs
Each night Backtrack writes `runs/<YYYY-MM-DD>/`:
- `night.log` — one timestamped line per event (ISO 8601 UTC). **The official >= 6 h unattended run is linked in the submission.**
- `events.jsonl` — machine-readable events; `journal/` — Omega durable task journal; `cases/<caseId>/` — evidence per case.
- `morning-report.html` / `.md` — the Regex Autopsy.
