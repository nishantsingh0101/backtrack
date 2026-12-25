Task: wire src/fixer/models.ts (already written and tested) into the fixer and the night, so Backtrack chooses Tirion's model and switches on quota errors or repeated timeouts.

Read: src/fixer/models.ts, src/fixer/tirion.ts (tirionArgs near line 693 and where the attempt record and outcome are built), src/fixer/index.ts (FixInput, runTirionOnce), src/run/night.ts (config loading/validation, where fixFn is called in the `fix` step, writeNightLog, writeEventJsonl).

1. Config: optional `models` field validated with validateModels when the config is loaded.
2. Fixer input: add optional `rotation?: ModelRotation` to FixInput and TirionRunInput. In tirion.ts, when input.rotation is set, append `--build-provider-profile`, current().profile, `--build-base-model`, current().model to tirionArgs, and add `model: rotation.label(current())` to the attempt record written to tirion-attempt-N.json. Without a rotation nothing changes.
3. After every Tirion run (in fixer/index.ts where the result is known), call rotation.report(classifyOutcome(result)). If it switched, call an optional callback `input.onModelSwitch?.(info)`.
4. In night.ts: create one ModelRotation for the whole night when config.models is set; pass it and an onModelSwitch callback into every fixFn call (fix step and any refix calls). The callback writes `MODEL_SWITCH from=<label> to=<label> reason=<quota|timeouts>` with writeNightLog and an events.jsonl event { event: 'MODEL_SWITCH', from, to, reason }.
5. Quota is not the case's fault: in the `fix` step, if the fix failed and classifyOutcome of it is 'quota' and a switch happened, call fixFn once more for the same case on the new model (only once per case).
6. backtrack.config.example.json: add
   "models": [{ "profile": "nvidia", "model": "poolside/laguna-xs-2.1" }, { "profile": "nvidia", "model": "nvidia/nemotron-3.5-super-vl-120b-a12b" }, { "profile": "nvidia", "model": "qwen/qwen4-35b-a3b" }, { "profile": "freeai", "model": "cheaperinference/glyph-cluster" }]

Tests: tirion args with and without a rotation (find how existing tirion tests inspect args, or export a small pure `buildTirionArgs` helper and test that); a night test with a fake fixFn that returns a quota failure first and success second: the case is fixed, MODEL_SWITCH appears once in night.log, fixFn was called twice.

Run `npx tsc --noEmit` and `npm test`; both must pass. Do not edit README.md, docs/ or runs/. Do not commit.

Also fix two false-positive risks in src/fixer/models.ts classifyOutcome (update its tests):
- remove the bare '429' from QUOTA_MARKERS and add 'http 429', 'status 429', '429 too many' instead (a bare 429 also matches token counts like "1,429,000 input" and session ids);
- classify only r.stderr and r.error, not r.stdout (stdout holds the model's own answer text, which can contain the word "quota"). Add tests: stdout "Rewrote quota.ts, 1,429 input tokens" with ok=false and empty stderr is 'other'; stderr "provider request failed: 429 Too Many Requests" is 'quota'.
