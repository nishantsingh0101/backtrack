import type { Case } from '../cases/model.ts';
import type { SonarClient } from '../sonar/client.ts';

export interface Prosecution {
  confirmed: boolean;
  beforeMs: number | 'timeout';
  attack: string;
  attackLength: number;
  growth: { len: number; ms: number | 'timeout' }[];
  reachability: { label: 'user-input' | 'internal' | 'unknown'; reason: string };
}

export interface Witness {
  safe: boolean;
  attackFixed: boolean;
  afterMs: number | 'timeout';
  equivalence: { verdict: 'equivalent' | 'different' | 'unprovable'; examples: string[]; reason: string };
  testsPass: boolean | null;
}

export async function scout(_sonar: SonarClient, _target: { repo: string; sonarProjectKey: string; localPath: string }): Promise<Case[]> {
  throw new Error('not implemented');
}

export async function prosecute(_c: Case, _opts?: { timeoutMs?: number; slowMs?: number }): Promise<Prosecution> {
  throw new Error('not implemented');
}

export async function witness(
  _c: Case,
  _newSource: string,
  _newFlags: string,
  _prosecution: Prosecution,
  _opts: { worktree: string; testCmd?: string },
): Promise<Witness> {
  throw new Error('not implemented');
}

export function createCrew(_opts?: { model?: string }): { agents: unknown[]; explain(kind: 'why' | 'changed' | 'report', facts: object): Promise<string> } {
  return {
    agents: [],
    async explain(_kind: 'why' | 'changed' | 'report', _facts: object): Promise<string> {
      return 'not implemented';
    },
  };
}
