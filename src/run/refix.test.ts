import { test } from 'node:test';
import assert from 'node:assert';
import { refixReason, buildRetryFacts, maxRefixRounds, MAX_REFIX_ROUNDS } from './refix.js';

test('refixReason returns still-slow when attackFixed is false', () => {
  const w = {
    attackFixed: false,
    equivalence: { verdict: 'equivalent', examples: [], reason: '' },
    testsPass: true,
  };
  assert.strictEqual(refixReason(w), 'still-slow');
});

test('refixReason returns different when equivalence verdict is different', () => {
  const w = {
    attackFixed: true,
    equivalence: { verdict: 'different', examples: [], reason: '' },
    testsPass: true,
  };
  assert.strictEqual(refixReason(w), 'different');
});

test('refixReason returns tests-failed when testsPass is false', () => {
  const w = {
    attackFixed: true,
    equivalence: { verdict: 'equivalent', examples: [], reason: '' },
    testsPass: false,
  };
  assert.strictEqual(refixReason(w), 'tests-failed');
});

test('refixReason returns null when everything passes (equivalent verdict)', () => {
  const w = {
    attackFixed: true,
    equivalence: { verdict: 'equivalent', examples: [], reason: '' },
    testsPass: true,
  };
  assert.strictEqual(refixReason(w), null);
});

test('refixReason returns null when verdict is unprovable but everything else passes', () => {
  const w = {
    attackFixed: true,
    equivalence: { verdict: 'unprovable', examples: [], reason: 'too complex' },
    testsPass: true,
  };
  assert.strictEqual(refixReason(w), null);
});

test('refixReason returns null when testsPass is null and verdict is unprovable', () => {
  const w = {
    attackFixed: true,
    equivalence: { verdict: 'unprovable', examples: [], reason: 'backreference' },
    testsPass: null,
  };
  assert.strictEqual(refixReason(w), null);
});

test('buildRetryFacts formats still-slow reason correctly', () => {
  const result = buildRetryFacts({
    reason: 'still-slow',
    oldSource: '(a+)+$',
    newSource: '(a+)+$',
    flags: '',
    afterMs: 2000,
    attack: 'a'.repeat(100) + 'X',
    attackLength: 101,
    examples: [],
  });
  assert.match(result, /Still slow: 2000 ms on an attack of length 101/);
  assert.match(result, /starting with/);
  assert.doesNotMatch(result, /\'a{100}/);
});

test('buildRetryFacts formats different reason with JSON-quoted examples', () => {
  const result = buildRetryFacts({
    reason: 'different',
    oldSource: '^a+$',
    newSource: '^b+$',
    flags: '',
    afterMs: 5,
    attack: 'a',
    attackLength: 1,
    examples: ['abc', 'def', 'ghi'],
  });
  assert.match(result, /Not equivalent\. The old regex \/\^a\+\$\/ and your regex \/\^b\+\$\//);
  assert.match(result, /disagree on these inputs:/);
  assert.match(result, /"abc", "def", "ghi"/);
  assert.match(result, /Keep exactly the same accepted strings\./);
});

test('buildRetryFacts formats tests-failed reason with testsOutputTail last 20 lines', () => {
  const lines = Array.from({ length: 30 }, (_, i) => `line${i + 1}`);
  const testsOutputTail = lines.join('\n');
  const result = buildRetryFacts({
    reason: 'tests-failed',
    oldSource: 'old',
    newSource: 'new',
    flags: '',
    afterMs: 5,
    attack: 'a',
    attackLength: 1,
    examples: [],
    testsOutputTail,
  });
  assert.match(result, /The target\'s tests failed after your change\./);
  // Last 20 lines are line11-line30
  assert.match(result, /line11/);
  assert.match(result, /line30/);
  // Lines line1-line10 should not be present
  assert.doesNotMatch(result, /line1[^0-9]/);
  assert.doesNotMatch(result, /line10/);
});

test('buildRetryFacts omits testsOutputTail when not provided for tests-failed', () => {
  const result = buildRetryFacts({
    reason: 'tests-failed',
    oldSource: 'old',
    newSource: 'new',
    flags: '',
    afterMs: 5,
    attack: 'a',
    attackLength: 1,
    examples: [],
  });
  assert.match(result, /The target\'s tests failed after your change\./);
  assert.strictEqual(result.length, 'The target\'s tests failed after your change.'.length);
});

test('buildRetryFacts cuts long text to 1500 characters', () => {
  // Create very long tests output to trigger truncation (need > 1500 chars total)
  const longLines = Array.from({ length: 500 }, (_, i) => `line${i} with a very long line of text that will definitely push us over the 1500 character limit when combined with the header and multiple lines`);
  const testsOutputTail = longLines.join('\n');
  const result = buildRetryFacts({
    reason: 'tests-failed',
    oldSource: 'old',
    newSource: 'new',
    flags: '',
    afterMs: 5,
    attack: 'a',
    attackLength: 1,
    examples: [],
    testsOutputTail,
  });
  assert.strictEqual(result.length, 1500);
});

test('maxRefixRounds returns MAX_REFIX_ROUNDS when configValue is undefined', () => {
  assert.strictEqual(maxRefixRounds(undefined), MAX_REFIX_ROUNDS);
});

test('maxRefixRounds returns configValue when it is an integer 0..5', () => {
  assert.strictEqual(maxRefixRounds(0), 0);
  assert.strictEqual(maxRefixRounds(1), 1);
  assert.strictEqual(maxRefixRounds(2), 2);
  assert.strictEqual(maxRefixRounds(3), 3);
  assert.strictEqual(maxRefixRounds(4), 4);
  assert.strictEqual(maxRefixRounds(5), 5);
});

test('maxRefixRounds throws when value is outside 0..5', () => {
  assert.throws(() => maxRefixRounds(7), { message: 'refixRounds must be an integer from 0 to 5' });
});

test('maxRefixRounds throws when value is not an integer', () => {
  assert.throws(() => maxRefixRounds(2.5), { message: 'refixRounds must be an integer from 0 to 5' });
  assert.throws(() => maxRefixRounds(-1), { message: 'refixRounds must be an integer from 0 to 5' });
  assert.throws(() => maxRefixRounds('2'), { message: 'refixRounds must be an integer from 0 to 5' });
  assert.throws(() => maxRefixRounds(null), { message: 'refixRounds must be an integer from 0 to 5' });
  assert.throws(() => maxRefixRounds({}), { message: 'refixRounds must be an integer from 0 to 5' });
});