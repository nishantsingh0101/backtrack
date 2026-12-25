Task (small, one new file plus its test): create src/run/refix.ts, pure functions with no I/O, and src/run/refix.test.ts.

Context: after Tirion rewrites a regex, the Witness checks it. Its result (see the `witness` function in src/agents/index.ts) has: attackFixed (boolean), afterMs (number or 'timeout'), equivalence { verdict: 'equivalent' | 'different' | 'unprovable' | string, examples: string[], reason: string }, testsPass (boolean or null), and optionally testsOutputTail (string).

Write exactly these exports:

export const MAX_REFIX_ROUNDS = 2;
export type RefixReason = 'still-slow' | 'different' | 'tests-failed';

export function refixReason(w: { attackFixed: boolean; equivalence: { verdict: string }; testsPass: boolean | null }): RefixReason | null
  - returns 'still-slow' if attackFixed is false;
  - else 'different' if equivalence.verdict === 'different';
  - else 'tests-failed' if testsPass === false;
  - else null (this includes verdict 'unprovable' with everything else passing).

export function buildRetryFacts(input: { reason: RefixReason; oldSource: string; newSource: string; flags: string; afterMs: number | 'timeout'; attack: string; attackLength: number; examples: string[]; testsOutputTail?: string }): string
  - 'still-slow': `Still slow: ${afterMs} ms on an attack of length ${attackLength} starting with ${JSON.stringify(attack.slice(0, 80))}. The rewrite must not have nested or overlapping quantifiers.`
  - 'different': `Not equivalent. The old regex /${oldSource}/${flags} and your regex /${newSource}/${flags} disagree on these inputs: ${examples.slice(0, 5).map(e => JSON.stringify(e)).join(', ')}. Keep exactly the same accepted strings.`
  - 'tests-failed': `The target's tests failed after your change.` followed by a newline and the last 20 lines of testsOutputTail when present.
  - the result is cut to at most 1500 characters.

export function maxRefixRounds(configValue: unknown): number
  - returns MAX_REFIX_ROUNDS when configValue is undefined;
  - returns configValue when it is an integer 0..5;
  - throws Error('refixRounds must be an integer from 0 to 5') otherwise.

Tests in src/run/refix.test.ts (node:test, assert, AAA style, one test per behaviour above, including: unprovable but passing returns null; examples are JSON-quoted; long text is cut to 1500; maxRefixRounds(7) throws).

Run `npx tsc --noEmit` and `npm test`; both must pass. Do not edit any other file. Do not commit.
