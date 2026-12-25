Continue an unfinished change. Already done in this worktree (keep it): src/fixer/models.ts (ModelRotation, classifyOutcome, validateModels), src/fixer/tirion.ts adds --build-provider-profile/--build-base-model from input.rotation and writes `model` into the attempt result, src/fixer/index.ts reports each attempt's outcome to input.rotation and calls input.onModelSwitch, src/run/night.ts loadConfig reads `models` with validateModels.

Remaining, in src/run/night.ts unless said otherwise:
1. loadConfig must also keep `refixRounds` (add `refixRounds?: number` to Config and copy raw.refixRounds); then replace `(config as any).refixRounds` with `config.refixRounds`.
2. In runNight, once per night: `const rotation = config.models ? new ModelRotation(config.models) : undefined;` (import ModelRotation as a value, not only a type) and
   `const onModelSwitch = (info) => { writeNightLog(nightDir, \`MODEL_SWITCH from=${rotation!.label(info.from)} to=${rotation!.label(info.to)} reason=${info.reason}\`); writeEventJsonl(nightDir, { event: 'MODEL_SWITCH', from: rotation!.label(info.from), to: rotation!.label(info.to), reason: info.reason }); };`
3. Pass `rotation` and `onModelSwitch` in the fixFn input object in the `fix` step and in the refix loop inside the `witness` step.
4. In the `fix` step: if `!fixResult.ok` and rotation exists and classifyOutcome({ ok: false, outcome: fixResult.outcome ?? '', error: fixResult.error }) === 'quota', call fixFn once more with the same input (the rotation has already switched) and use that result instead. Only once per case. Log `QUOTA_RETRY case=<id> model=<label of rotation.current()>`.
5. Record the model on the case: after each fix, if fixResult.model is set, push it to `caseEntry.models` (add `models?: string[]` to the case type in src/report/types.ts), no duplicates.
6. backtrack.config.example.json: add
   "refixRounds": 2,
   "models": [{ "profile": "nvidia", "model": "poolside/laguna-xs-2.1" }, { "profile": "nvidia", "model": "nvidia/nemotron-3.5-super-vl-120b-a12b" }, { "profile": "nvidia", "model": "qwen/qwen4-35b-a3b" }, { "profile": "freeai", "model": "cheaperinference/glyph-cluster" }]
7. Tests (new file src/run/models-night.test.ts, copy the setup pattern of src/run/refix-night.test.ts): a fake fixFn returning { ok: false, outcome: 'failed', error: 'provider request failed: 429 Too Many Requests' } the first time and a success the second time, with config.models set to two entries: fixFn is called twice, night.log contains exactly one MODEL_SWITCH and one QUOTA_RETRY. A second test: loadConfig keeps refixRounds 1 from a temp config file. Also a test in src/fixer that runTirionOnce's args include --build-provider-profile when a rotation is passed (if hard to reach, export a small pure helper `modelArgs(rotation?: ModelRotation): string[]` from tirion.ts, use it in runTirionOnce, and test that).

Run `npx tsc --noEmit` and `npm test`; both must pass. Do not edit README.md, docs/ or runs/. Do not commit.
