export type ModelEntry = { profile: string; model: string; label?: string };
export type RunOutcome = 'ok' | 'quota' | 'timeout' | 'other';

export const TIMEOUTS_BEFORE_SWITCH = 2;
export const QUOTA_COOLDOWN_MS = 60 * 60 * 1000;
export const QUOTA_MARKERS = ['http 429', 'status 429', '429 too many', 'quota', 'rate limit', 'rate-limit', 'resource_exhausted', 'too many requests', 'insufficient credits', 'daily limit'] as const;

export function validateModels(value: unknown): ModelEntry[] | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error('models must be a non-empty array of { profile, model }');
  }
  for (const entry of value) {
    if (
      typeof entry !== 'object' ||
      entry === null ||
      typeof (entry as Record<string, unknown>).profile !== 'string' ||
      (entry as Record<string, unknown>).profile === '' ||
      typeof (entry as Record<string, unknown>).model !== 'string' ||
      (entry as Record<string, unknown>).model === ''
    ) {
      throw new Error('models must be a non-empty array of { profile, model }');
    }
    if ('label' in entry && (entry as Record<string, unknown>).label !== undefined && typeof (entry as Record<string, unknown>).label !== 'string') {
      throw new Error('models must be a non-empty array of { profile, model }');
    }
  }
  return value.map((entry) => ({ ...entry as ModelEntry }));
}

export interface ClassifyOutcomeInput { ok: boolean; outcome?: string; stdout?: string; stderr?: string; error?: string; exitCode?: number }

export function classifyOutcome(r: ClassifyOutcomeInput): RunOutcome {
  if (r.ok) {
    return 'ok';
  }
  const combined = (r.stderr ?? '') + (r.error ?? '');
  const lowerCombined = combined.toLowerCase();
  for (const marker of QUOTA_MARKERS) {
    if (lowerCombined.includes(marker)) {
      return 'quota';
    }
  }
  if (lowerCombined.includes('--timeout elapsed') || lowerCombined.includes('time limit ended') || lowerCombined.includes('cancelled after')) {
    return 'timeout';
  }
  if (lowerCombined.includes('interrupted by termination signal')) {
    return 'timeout';
  }
  if (r.exitCode === 143) {
    return 'timeout';
  }
  if (r.outcome === 'timeout') {
    return 'timeout';
  }
  return 'other';
}

type CoolingEntry = ModelEntry & { cooldownEnds: number };

export class ModelRotation {
  private currentOffset: number = 0;
  private cooldownEnds: Map<ModelEntry, number> = new Map();
  private timeoutStreak: number = 0;

  constructor(
    private entries: ModelEntry[],
    private now: () => number = Date.now
  ) {}

  current(): ModelEntry {
    return this.entries[this.currentOffset];
  }

  label(e: ModelEntry): string {
    return `${e.profile}/${e.model}`;
  }

  report(outcome: RunOutcome): { switched: boolean; from?: ModelEntry; to?: ModelEntry; reason?: 'quota' | 'timeouts' } {
    const now = this.now();
    const currentEntry = this.entries[this.currentOffset];

    if (outcome === 'ok') {
      this.timeoutStreak = 0;
      return { switched: false };
    }

    if (outcome === 'quota') {
      this.cooldownEnds.set(currentEntry, now + QUOTA_COOLDOWN_MS);
      this.timeoutStreak = 0;
      const next = this.findNextEligible(now);
      if (next) {
        const from = this.entries[this.currentOffset];
        this.currentOffset = next.index;
        return { switched: true, from, to: next.entry, reason: 'quota' };
      }
      return { switched: false };
    }

    if (outcome === 'timeout') {
      this.timeoutStreak += 1;
      if (this.timeoutStreak >= TIMEOUTS_BEFORE_SWITCH) {
        this.timeoutStreak = 0;
        const next = this.findNextEligible(now);
        if (next) {
          const from = this.entries[this.currentOffset];
          this.currentOffset = next.index;
          return { switched: true, from, to: next.entry, reason: 'timeouts' };
        }
        return { switched: false };
      }
      return { switched: false };
    }

    // 'other' - do nothing
    return { switched: false };
  }

  private findNextEligible(now: number): { index: number; entry: ModelEntry } | undefined {
    const n = this.entries.length;
    for (let i = 1; i < n; i++) {
      const idx = (this.currentOffset + i) % n;
      const candidate = this.entries[idx];
      const cooldownEnd = this.cooldownEnds.get(candidate);
      if (cooldownEnd === undefined || cooldownEnd <= now) {
        return { index: idx, entry: candidate };
      }
    }
    // All entries are cooling down - pick the one whose cooldown ends first
    let earliestEnd = Infinity;
    let earliestIdx = -1;
    let earliestEntry: ModelEntry | undefined;
    for (let i = 0; i < n; i++) {
      const cooldownEnd = this.cooldownEnds.get(this.entries[i]);
      if (cooldownEnd !== undefined && cooldownEnd < earliestEnd) {
        earliestEnd = cooldownEnd;
        earliestIdx = i;
        earliestEntry = this.entries[i];
      }
    }
    if (earliestIdx >= 0 && earliestEntry) {
      return { index: earliestIdx, entry: earliestEntry };
    }
    // Fallback (shouldn't happen if we have entries)
    return { index: 0, entry: this.entries[0] };
  }
}