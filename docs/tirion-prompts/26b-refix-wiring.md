Task: use src/run/refix.ts (already written and tested) inside the `witness` step of src/run/night.ts, so a rejected rewrite goes back to Tirion with the reason.

Read: src/run/refix.ts, the `fix` and `witness` step handlers in src/run/night.ts (around lines 584 to 660), src/fixer/index.ts (FixInput.retryFacts).

In the `witness` step handler, after `const witnessResult = await witnessFn(...)` (the non-simulate path), add a loop:

  const rounds = maxRefixRounds((config as any).refixRounds);
  let current = witnessResult; let round = 0;
  while (round < rounds && !dryRun && !shouldStop()) {
    const reason = refixReason(current); if (!reason) break;
    round += 1;
    writeNightLog(nightDir, `REFIX case=${c.id} round=${round} reason=${reason}`);
    writeEventJsonl(nightDir, { event: 'REFIX', caseId: c.id, round, reason });
    fs.writeFileSync(path.join(caseDirAbs, `witness-round-${round - 1}.json`), JSON.stringify(current, null, 2) + '\n');
    reset the flagged file exactly like the fix step does: targetGit.forCwd(wt).runGit(['checkout', '--', c.file]) inside try/catch;
    const retryFacts = buildRetryFacts({ reason, oldSource: c.pattern, newSource: current.newSource ?? newSource, flags: newFlags, afterMs: current.afterMs, attack: state.prosecution?.attack ?? '', attackLength: state.prosecution?.attackLength ?? 0, examples: current.equivalence?.examples ?? [], testsOutputTail: (current as any).testsOutputTail });
    const refix = await withNetworkRetry(() => fixFn({ same fields as in the fix step, plus retryFacts }), retryOpts());
    copyTirionArtifacts(wt, c.id, caseDirAbs);
    caseEntry.tirionAttempts = (caseEntry.tirionAttempts ?? 0) + (refix.attempts ?? 1);
    if (!refix.ok || !refix.newSource) break;
    state.fix = refix; caseEntry.after = refix.newSource;
    current = await witnessFn(c, refix.newSource, refix.newFlags ?? newFlags, state.prosecution!, { worktree: wt, testCmd: target?.testCmd });
  }
  caseEntry.refixRounds = round;
  then use `current` everywhere the handler used `witnessResult` afterwards (state.witness, witness.json, caseEntry.afterMs, equivalence, tests, and the returned result).

Use the real names in the file: if the deadline helper is not called shouldStop in that scope, use the one the case loop uses. `caseEntry.refixRounds` may already exist as an optional field in src/report/types.ts; add it there if not (refixRounds?: number).

Tests in a new file src/run/refix-night.test.ts using the deps that night.test.ts already injects (copy its setup pattern): a fake witness that returns still-slow first and passing second; assert fixFn was called twice, the second call had retryFacts starting with "Still slow", and report.json has refixRounds 1. A second test: witness returns verdict 'unprovable' with attackFixed true and testsPass true; assert fixFn was called once.

Run `npx tsc --noEmit` and `npm test`; both must pass. Do not edit README.md, docs/ or runs/. Do not commit.
