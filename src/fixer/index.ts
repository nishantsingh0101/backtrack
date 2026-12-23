import type { Case } from '../cases/model.ts';

export interface FixInput {
  caseRecord: Case;
  worktree: string;
  attackPreview: string;
  attackLength: number;
  growth: { len: number; ms: number | 'timeout' }[];
  memoryHints: string[];
  retryFacts?: string;
}

export interface FixResult {
  ok: boolean;
  newSource?: string;
  newFlags?: string;
  sessionId?: string;
  outcome: string;
  exitCode: number;
  attempts: number;
  changedFiles: string[];
  error?: string;
}

export async function fixWithTirion(_input: FixInput): Promise<FixResult> {
  throw new Error('not implemented');
}
