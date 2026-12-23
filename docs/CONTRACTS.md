# Module contracts (Tasks 05, 06, 07 are built in parallel against these exact exports)

Existing modules (do not change their signatures): `src/regex/*` (parseLiteral, checkRegex, timeAttack, growthCurve,
equivalence, differential), `src/sonar/client.ts` (SonarClient), `src/git/client.ts` (GitClient),
`src/cases/model.ts` (Case, caseId), `src/run/journal.ts` (runCaseSteps(nightDir, caseId, stepsDefs)),
`src/run/log.ts` (writeNightLog, writeEventJsonl), `src/report/site.ts` (writeSite, writeMorningReport).

## Task 06: `src/fixer/index.ts`
```ts
export interface FixInput {
  caseRecord: Case;                 // from src/cases/model.ts
  worktree: string;                 // absolute path of the git worktree for this case
  attackPreview: string;            // first 120 chars of the attack string
  attackLength: number;
  growth: { len: number; ms: number | "timeout" }[];
  memoryHints: string[];            // rewrite patterns that passed before (may be empty)
  retryFacts?: string;              // set on the single retry: what failed last time
}
export interface FixResult {
  ok: boolean;                      // Tirion completed and changed exactly the flagged regex
  newSource?: string; newFlags?: string;
  sessionId?: string; outcome: string; exitCode: number;
  attempts: number; changedFiles: string[]; error?: string;
}
export async function fixWithTirion(input: FixInput): Promise<FixResult>;
```

## Task 05: `src/agents/index.ts`
```ts
export interface Prosecution { confirmed: boolean; beforeMs: number | "timeout"; attack: string; attackLength: number;
  growth: { len: number; ms: number | "timeout" }[]; reachability: { label: "user-input" | "internal" | "unknown"; reason: string }; }
export interface Witness { safe: boolean; attackFixed: boolean; afterMs: number | "timeout";
  equivalence: { verdict: "equivalent" | "different" | "unprovable"; examples: string[]; reason: string };
  testsPass: boolean | null; }
export async function scout(sonar: SonarClient, target: { repo: string; sonarProjectKey: string; localPath: string }): Promise<Case[]>;
export async function prosecute(c: Case, opts?: { timeoutMs?: number; slowMs?: number }): Promise<Prosecution>;
export async function witness(c: Case, newSource: string, newFlags: string, prosecution: Prosecution,
  opts: { worktree: string; testCmd?: string }): Promise<Witness>;
export function createCrew(opts?: { model?: string }): { agents: unknown[]; explain(kind: "why" | "changed" | "report", facts: object): Promise<string> };
```
`createCrew` defines the six Omega agents (scout, prosecutor, fixer-desk, witness, gatekeeper, reporter) with `handoffs`;
`explain` is the ONLY place a model is called and must fall back to a deterministic sentence if the model fails.

## Task 07: `src/gate/decide.ts`, `src/run/night.ts`, CLI wiring
```ts
export function decide(x: { attackFixed: boolean; equivalence: string; testsPass: boolean | null; gate: "OK" | "ERROR" | "NONE" }):
  { decision: "merged" | "needs-human" | "failed"; reasons: string[] };
export async function runNight(opts: { configPath: string; until?: string; maxCases?: number; dryRun?: boolean }): Promise<void>;
```
`runNight` per case runs runCaseSteps with steps: prosecute, fix, witness, pr, gate, decide, then merge or park
(idempotency key `<caseId>:<step>`), writes runs/<night>/report.json (Report data model in docs/SPEC.md) after every case,
and calls writeMorningReport at the end. `--dry-run` skips push/PR/merge. CLI: `run`, `drill`, `report`, `site`, `doctor`.
