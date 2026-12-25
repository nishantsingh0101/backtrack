/**
 * Refix logic for retrying regex rewrites after witness feedback.
 * Pure functions with no I/O.
 */

export const MAX_REFIX_ROUNDS = 2;

export type RefixReason = 'still-slow' | 'different' | 'tests-failed';

export function refixReason(w: { attackFixed: boolean; equivalence: { verdict: string }; testsPass: boolean | null }): RefixReason | null {
  if (!w.attackFixed) {
    return 'still-slow';
  }
  if (w.equivalence.verdict === 'different') {
    return 'different';
  }
  if (w.testsPass === false) {
    return 'tests-failed';
  }
  return null;
}

export function buildRetryFacts(input: {
  reason: RefixReason;
  oldSource: string;
  newSource: string;
  flags: string;
  afterMs: number | 'timeout';
  attack: string;
  attackLength: number;
  examples: string[];
  testsOutputTail?: string;
}): string {
  let result: string;

  if (input.reason === 'still-slow') {
    result = `Still slow: ${input.afterMs} ms on an attack of length ${input.attackLength} starting with ${JSON.stringify(input.attack.slice(0, 80))}. The rewrite must not have nested or overlapping quantifiers.`;
  } else if (input.reason === 'different') {
    result = `Not equivalent. The old regex /${input.oldSource}/${input.flags} and your regex /${input.newSource}/${input.flags} disagree on these inputs: ${input.examples.slice(0, 5).map(e => JSON.stringify(e)).join(', ')}. Keep exactly the same accepted strings.`;
  } else if (input.reason === 'tests-failed') {
    result = `The target's tests failed after your change.`;
    if (input.testsOutputTail) {
      const lastLines = input.testsOutputTail.split('\n').slice(-20).join('\n');
      result += '\n' + lastLines;
    }
  } else {
    result = '';
  }

  // Cut to at most 1500 characters
  if (result.length > 1500) {
    return result.slice(0, 1500);
  }
  return result;
}

export function maxRefixRounds(configValue: unknown): number {
  if (configValue === undefined) {
    return MAX_REFIX_ROUNDS;
  }
  if (typeof configValue === 'number' && Number.isInteger(configValue) && configValue >= 0 && configValue <= 5) {
    return configValue;
  }
  throw new Error('refixRounds must be an integer from 0 to 5');
}