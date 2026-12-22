# Task 05 — Omega agents and handoffs
src/agents/: define with `agent({...})` and `createOmega` from @future-agi/omega-core:
scout, prosecutor, fixer-desk, witness, gatekeeper, reporter. Each has one job, tools for its job, and `handoffs`
to the next role. Tools wrap Task 02/03 functions. The model only writes: (a) prosecutor "why it matters" in 2
sentences grounded in timing + reachability facts, (b) witness plain-English summary of examples that changed,
(c) reporter prose. All verdicts are computed in code and passed to the model as facts.
Reachability heuristic (prosecutor tool): search the file/call sites for req., request., body, query, headers,
params, process.argv, readFile, stdin -> user-input|internal|unknown with the matching line as the reason.
Test the tools without a model; add one keyless test with a stub provider.
