import { test } from 'node:test';
import assert from 'node:assert';
import { decide } from './decide.js';

type Input = {
  attackFixed: boolean;
  equivalence: string;
  testsPass: boolean | null;
  gate: 'OK' | 'ERROR' | 'NONE';
};

function make(
  attackFixed: boolean,
  equivalence: string,
  testsPass: boolean | null,
  gate: 'OK' | 'ERROR' | 'NONE',
): Input {
  return { attackFixed, equivalence, testsPass, gate };
}

test('decide merges only when all conditions pass', () => {
  const result = decide(make(true, 'equivalent', true, 'OK'));
  assert.deepStrictEqual(result, { decision: 'merged', reasons: [] });
});

test('decide fails when attack not fixed', () => {
  const result = decide(make(false, 'equivalent', true, 'OK'));
  assert.strictEqual(result.decision, 'failed');
  assert.ok(result.reasons.includes('attack not fixed'));
});

test('decide needs-human when equivalence is different', () => {
  const result = decide(make(true, 'different', true, 'OK'));
  assert.strictEqual(result.decision, 'needs-human');
  assert.ok(result.reasons.some((r) => r.includes('equivalence') && r.includes('different')));
});

test('decide needs-human when equivalence is unprovable', () => {
  const result = decide(make(true, 'unprovable', true, 'OK'));
  assert.strictEqual(result.decision, 'needs-human');
  assert.ok(result.reasons.some((r) => r.includes('equivalence') && r.includes('unprovable')));
});

test('decide fails when tests fail', () => {
  const result = decide(make(true, 'equivalent', false, 'OK'));
  assert.strictEqual(result.decision, 'failed');
  assert.ok(result.reasons.includes('tests failed'));
});

test('decide needs-human when tests are skipped/null but others pass', () => {
  const result = decide(make(true, 'equivalent', null, 'OK'));
  assert.strictEqual(result.decision, 'needs-human');
  assert.ok(result.reasons.some((r) => r.includes('tests')));
});

test('decide needs-human when gate is ERROR', () => {
  const result = decide(make(true, 'equivalent', true, 'ERROR'));
  assert.strictEqual(result.decision, 'needs-human');
  assert.ok(result.reasons.some((r) => r.includes('quality gate') && r.includes('failed')));
});

test('decide needs-human when gate is NONE', () => {
  const result = decide(make(true, 'equivalent', true, 'NONE'));
  assert.strictEqual(result.decision, 'needs-human');
  assert.ok(result.reasons.some((r) => r.includes('quality gate') && r.includes('missing')));
});

// Exhaustive combinations: 2 (attackFixed) * 3 (equivalence) * 3 (testsPass) * 3 (gate) = 54
test('decide covers every combination deterministically', () => {
  const attackFixedVals = [true, false];
  const equivalenceVals = ['equivalent', 'different', 'unprovable'];
  const testsPassVals: (boolean | null)[] = [true, false, null];
  const gateVals: ('OK' | 'ERROR' | 'NONE')[] = ['OK', 'ERROR', 'NONE'];

  let count = 0;
  for (const attackFixed of attackFixedVals) {
    for (const equivalence of equivalenceVals) {
      for (const testsPass of testsPassVals) {
        for (const gate of gateVals) {
          count++;
          const result = decide({ attackFixed, equivalence, testsPass, gate });
          const shouldMerge = attackFixed && equivalence === 'equivalent' && testsPass === true && gate === 'OK';
          if (shouldMerge) {
            assert.strictEqual(result.decision, 'merged', `expected merged for ${JSON.stringify({ attackFixed, equivalence, testsPass, gate })}`);
            assert.deepStrictEqual(result.reasons, []);
          } else {
            assert.notStrictEqual(result.decision, 'merged', `should not merge for ${JSON.stringify({ attackFixed, equivalence, testsPass, gate })}`);
            assert.ok(result.reasons.length > 0, `reasons required for ${JSON.stringify({ attackFixed, equivalence, testsPass, gate })}`);
            // classification: hard failure when attack not fixed or tests explicitly failed
            if (!attackFixed || testsPass === false) {
              assert.strictEqual(result.decision, 'failed', `expected failed for ${JSON.stringify({ attackFixed, equivalence, testsPass, gate })}`);
            } else {
              assert.strictEqual(result.decision, 'needs-human', `expected needs-human for ${JSON.stringify({ attackFixed, equivalence, testsPass, gate })}`);
            }
          }
        }
      }
    }
  }
  assert.strictEqual(count, 54);
});

