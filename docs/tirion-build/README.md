# Tirion build record
Evidence that Tirion built Backtrack. For every task in `docs/tirion-prompts/`:
1. Run the task in Tirion from the repo root (`Implement docs/tirion-prompts/NN-....md. Follow AGENTS.md.`).
2. After it finishes, export the session (`/export` in Tirion) to `docs/tirion-build/NN-<task>.html` (or .md).
3. Commit the code and the export together, message `Task NN: <what> (built with Tirion)`.

| Task | Session export | Commit |
|---|---|---|
