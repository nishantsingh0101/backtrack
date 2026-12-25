Task (small: one new file plus its test): create src/fixer/models.ts and src/fixer/models.test.ts. Pure code, no I/O.

export type ModelEntry = { profile: string; model: string; label?: string };
export type RunOutcome = 'ok' | 'quota' | 'timeout' | 'other';
export const TIMEOUTS_BEFORE_SWITCH = 2;
export const QUOTA_COOLDOWN_MS = 60 * 60 * 1000;
export const QUOTA_MARKERS = ['429', 'quota', 'rate limit', 'rate-limit', 'resource_exhausted', 'too many requests', 'insufficient credits', 'daily limit'];

export function validateModels(value: unknown): ModelEntry[] | undefined
  - undefined when value is undefined;
  - otherwise value must be a non-empty array of objects with non-empty string profile and model (label optional string); return a copy; else throw Error('models must be a non-empty array of { profile, model }').

export function classifyOutcome(r: { ok: boolean; outcome: string; stdout?: string; stderr?: string; error?: string }): RunOutcome
  - 'ok' when r.ok;
  - 'quota' when the lower-cased stdout+stderr+error includes any QUOTA_MARKERS entry (use includes, no regex);
  - 'timeout' when r.outcome === 'timeout';
  - else 'other'.

export class ModelRotation {
  constructor(entries: ModelEntry[], now: () => number = Date.now)
  current(): ModelEntry
  report(outcome: RunOutcome): { switched: boolean; from?: ModelEntry; to?: ModelEntry; reason?: 'quota' | 'timeouts' }
    - 'ok' resets the timeout streak, no switch;
    - 'quota' marks the current entry as cooling down until now()+QUOTA_COOLDOWN_MS and switches;
    - 'timeout' increments the streak; at TIMEOUTS_BEFORE_SWITCH it switches (reason 'timeouts') and resets the streak;
    - 'other' does nothing;
    - switching goes to the next entry in order, wrapping around, skipping entries still cooling down; if all are cooling down, pick the one whose cooldown ends first.
  label(e: ModelEntry): string returns `${e.profile}/${e.model}`.
}

Tests (node:test, assert, AAA, fake clock): validate ok and invalid inputs; each QUOTA_MARKERS entry classifies as 'quota'; plain failure is 'other'; timeout outcome; switch on quota; no switch after 1 timeout, switch after 2; ok resets the streak; wrap-around skips a cooling entry; cooldown expires after advancing the fake clock; all cooling picks the earliest.

Run `npx tsc --noEmit` and `npm test`; both must pass. Do not edit any other file. Do not commit.
