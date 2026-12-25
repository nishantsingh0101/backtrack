Urgent bug fix: the model rotation never switches models in a real run.

Evidence from a real night: two cases in a row ended with "Tirion did not produce a fix (timeout)", but no MODEL_SWITCH was logged. In runs/.../cases/<id>/tirion-result.json the result has outcome "failed" and no "model" field, and the error text contains "warning: --timeout elapsed; cancelling the run" and "cancelled after 15m 01s".

Causes:
1. src/fixer/index.ts only calls `input.rotation.report(...)` when `first.model` / `second.model` is set, but runTirionOnce never puts `model` on the FixResult it returns (it only writes it into the attempt JSON payload). So report() is never called.
2. classifyOutcome in src/fixer/models.ts returns 'timeout' only when outcome === 'timeout'. Tirion's own --timeout cancellation comes back as outcome 'failed' with that text in stderr/error.

Fix:
1. In src/fixer/tirion.ts, set `model` (the "profile/model" label of the rotation's current entry, when a rotation is used) on the result object runTirionOnce returns (the FixResultShape / result), not only in the written payload.
2. In src/fixer/index.ts, call rotation.report(classifyOutcome(...)) after EVERY attempt whenever input.rotation is set, regardless of result.model. Pass stderr and error to classifyOutcome (read them from the attempt record or the result; stdout must not be used).
3. In src/fixer/models.ts classifyOutcome: return 'timeout' when outcome === 'timeout' OR the lower-cased stderr+error contains any of: "--timeout elapsed", "time limit ended", "cancelled after". Keep the quota check first.
4. Tests: classifyOutcome on { ok:false, outcome:'failed', error:'warning: --timeout elapsed; cancelling the run ... cancelled after 15m 01s' } is 'timeout'; a fixer test with a rotation of two entries and a fake runTirionOnce that fails twice with that timeout text: rotation.current() is the second entry afterwards and onModelSwitch was called once with reason 'timeouts'; the returned FixResult has `model` set.

Run `npx tsc --noEmit` and `npm test`; both must pass with 0 failures. Do not edit README.md, docs/ or runs/. Do not commit.
