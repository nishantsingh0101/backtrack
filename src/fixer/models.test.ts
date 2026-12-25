import { test, suite } from 'node:test';
import assert from 'node:assert';
import { validateModels, classifyOutcome, ModelRotation, ModelEntry, RunOutcome, QUOTA_MARKERS } from './models.js';

suite('validateModels', () => {
  test('returns undefined when value is undefined', () => {
    assert.strictEqual(validateModels(undefined), undefined);
  });

  test('returns a copy of valid array', () => {
    const input = [{ profile: 'openai', model: 'gpt-4', label: 'GPT-4' }];
    const result = validateModels(input);
    assert.ok(result);
    assert.deepStrictEqual(result, input);
    assert.notStrictEqual(result![0], input[0]); // Should be a copy
  });

  test('works with multiple entries', () => {
    const input = [
      { profile: 'openai', model: 'gpt-4' },
      { profile: 'anthropic', model: 'claude-3', label: 'Claude 3 Opus' },
    ];
    const result = validateModels(input);
    assert.ok(result);
    assert.strictEqual(result!.length, 2);
  });

  test('throws for empty array', () => {
    assert.throws(() => validateModels([]), { message: 'models must be a non-empty array of { profile, model }' });
  });

  test('throws for non-array', () => {
    assert.throws(() => validateModels('not an array'), { message: 'models must be a non-empty array of { profile, model }' });
  });

  test('throws for entry missing profile', () => {
    assert.throws(() => validateModels([{ model: 'gpt-4' }]), { message: 'models must be a non-empty array of { profile, model }' });
  });

  test('throws for entry with empty profile', () => {
    assert.throws(() => validateModels([{ profile: '', model: 'gpt-4' }]), { message: 'models must be a non-empty array of { profile, model }' });
  });

  test('throws for entry missing model', () => {
    assert.throws(() => validateModels([{ profile: 'openai' }]), { message: 'models must be a non-empty array of { profile, model }' });
  });

  test('throws for entry with empty model', () => {
    assert.throws(() => validateModels([{ profile: 'openai', model: '' }]), { message: 'models must be a non-empty array of { profile, model }' });
  });

  test('throws for null entry', () => {
    assert.throws(() => validateModels([null]), { message: 'models must be a non-empty array of { profile, model }' });
  });

  test('throws for entry with invalid label type', () => {
    const invalid = { profile: 'openai', model: 'gpt-4', label: 123 } as unknown as unknown as ModelEntry;
    assert.throws(
      () => validateModels([invalid]),
      { message: 'models must be a non-empty array of { profile, model }' }
    );
  });
});

suite('classifyOutcome', () => {
  test('returns ok when r.ok is true', () => {
    assert.strictEqual(classifyOutcome({ ok: true, outcome: 'success', stdout: '' }), 'ok');
    assert.strictEqual(classifyOutcome({ ok: true, outcome: 'anything', stdout: '429' }), 'ok');
  });

  test('returns quota for each QUOTA_MARKERS entry in stderr', () => {
    for (const marker of QUOTA_MARKERS) {
      assert.strictEqual(
        classifyOutcome({ ok: false, outcome: 'error', stderr: marker }),
        'quota',
        `marker: ${marker}`
      );
    }
  });

  test('returns quota for each QUOTA_MARKERS entry in error', () => {
    for (const marker of QUOTA_MARKERS) {
      assert.strictEqual(
        classifyOutcome({ ok: false, outcome: 'error', error: marker }),
        'quota',
        `marker: ${marker}`
      );
    }
  });

  test('case-insensitive quota detection in stderr', () => {
    assert.strictEqual(classifyOutcome({ ok: false, outcome: 'error', stderr: 'RATE LIMIT EXCEEDED' }), 'quota');
    assert.strictEqual(
      classifyOutcome({ ok: false, outcome: 'error', stderr: 'Too Many Requests' }),
      'quota'
    );
    assert.strictEqual(classifyOutcome({ ok: false, outcome: 'error', stderr: 'QUOTA' }), 'quota');
  });

  test('returns quota when marker appears in stderr', () => {
    assert.strictEqual(
      classifyOutcome({ ok: false, outcome: 'error', stderr: 'Request failed: rate limit hit' }),
      'quota'
    );
    assert.strictEqual(
      classifyOutcome({ ok: false, outcome: 'error', stderr: '', error: 'Error: quota exceeded' }),
      'quota'
    );
  });

  test('returns timeout when outcome is timeout', () => {
    assert.strictEqual(classifyOutcome({ ok: false, outcome: 'timeout', stdout: '' }), 'timeout');
    assert.strictEqual(classifyOutcome({ ok: false, outcome: 'timeout', stderr: 'some error' }), 'timeout');
  });

  test('returns other for plain failure', () => {
    assert.strictEqual(
      classifyOutcome({ ok: false, outcome: 'error', stderr: 'something went wrong' }),
      'other'
    );
    assert.strictEqual(
      classifyOutcome({ ok: false, outcome: 'error', stderr: '', error: '' }),
      'other'
    );
    assert.strictEqual(classifyOutcome({ ok: false, outcome: 'error' }), 'other');
  });

  test('detects 429 status code in stderr as quota', () => {
    assert.strictEqual(classifyOutcome({ ok: false, outcome: 'error', stderr: 'http 429' }), 'quota');
  });

  test('stdout with 429 token count is other, not quota', () => {
    // A bare 429 can appear in token counts like "1,429,000 input" - should not match as quota
    assert.strictEqual(
      classifyOutcome({ ok: false, outcome: 'error', stdout: 'Rewrote quota.ts, 1,429 input tokens', stderr: '' }),
      'other'
    );
  });

  test('stderr with 429 too many is quota', () => {
    assert.strictEqual(
      classifyOutcome({ ok: false, outcome: 'error', stdout: '', stderr: 'provider request failed: 429 too many requests' }),
      'quota'
    );
  });

  test('status 429 in stderr is quota', () => {
    assert.strictEqual(
      classifyOutcome({ ok: false, outcome: 'error', stdout: '', stderr: 'status 429: rate limit exceeded' }),
      'quota'
    );
  });

  test('quota word in stdout is other (not in stderr)', () => {
    // stdout holds model output which may contain 'quota' in text, not actual errors
    assert.strictEqual(
      classifyOutcome({ ok: false, outcome: 'error', stdout: 'The file was not modified due to quota limits', stderr: '' }),
      'other'
    );
  });

  test('timeout text in error is classified as timeout even when outcome is failed', () => {
    assert.strictEqual(
      classifyOutcome({
        ok: false,
        outcome: 'failed',
        error: 'warning: --timeout elapsed; cancelling the run ... cancelled after 15m 01s',
      }),
      'timeout'
    );
  });

  test('interrupted by termination signal in error is classified as timeout', () => {
    assert.strictEqual(
      classifyOutcome({
        ok: false,
        outcome: 'failed',
        error: 'process interrupted by termination signal (SIGTERM)',
      }),
      'timeout'
    );
  });

  test('interrupted by termination signal in stderr is classified as timeout', () => {
    assert.strictEqual(
      classifyOutcome({
        ok: false,
        outcome: 'failed',
        stderr: 'interrupted by termination signal (SIGTERM)',
      }),
      'timeout'
    );
  });

  test('exit code 143 is classified as timeout', () => {
    assert.strictEqual(
      classifyOutcome({
        ok: false,
        outcome: 'failed',
        exitCode: 143,
      }),
      'timeout'
    );
  });

  test('quota wins over timeout when exit code is 143 and stderr has quota marker', () => {
    assert.strictEqual(
      classifyOutcome({
        ok: false,
        outcome: 'failed',
        stderr: 'status 429: too many requests',
        exitCode: 143,
      }),
      'quota'
    );
  });
});

suite('ModelRotation', () => {
  const entry1: ModelEntry = { profile: 'openai', model: 'gpt-4' };
  const entry2: ModelEntry = { profile: 'anthropic', model: 'claude-3' };
  const entry3: ModelEntry = { profile: 'google', model: 'gemini-pro' };

  function createRotation(entries: ModelEntry[], now = 0): ModelRotation {
    return new ModelRotation(entries, () => now);
  }

  test('current() returns first entry', () => {
    const rot = createRotation([entry1, entry2]);
    assert.strictEqual(rot.current(), entry1);
  });

  test('label() returns profile/model', () => {
    const rot = createRotation([entry1]);
    assert.strictEqual(rot.label(entry1), 'openai/gpt-4');
    assert.strictEqual(rot.label(entry2), 'anthropic/claude-3');
  });

  test("report('ok') resets timeout streak, no switch", () => {
    const rot = createRotation([entry1, entry2], 100);
    rot.report('timeout'); // First timeout
    const result = rot.report('ok');
    assert.deepStrictEqual(result, { switched: false });
  });

  test("report('timeout') increments streak, no switch after 1", () => {
    const rot = createRotation([entry1, entry2], 100);
    const result = rot.report('timeout');
    assert.deepStrictEqual(result, { switched: false });
  });

  test("report('timeout') switches after TIMEOUTS_BEFORE_SWITCH (2)", () => {
    const rot = createRotation([entry1, entry2], 100);
    rot.report('timeout'); // First timeout
    const result = rot.report('timeout'); // Second timeout
    assert.strictEqual(result.switched, true);
    assert.strictEqual(result.from, entry1);
    assert.strictEqual(result.to, entry2);
    assert.strictEqual(result.reason, 'timeouts');
  });

  test("report('quota') sets cooldown and switches to next entry", () => {
    const rot = createRotation([entry1, entry2], 100);
    const result = rot.report('quota');
    assert.strictEqual(result.switched, true);
    assert.strictEqual(result.from, entry1);
    assert.strictEqual(result.to, entry2);
    assert.strictEqual(result.reason, 'quota');
  });

  test("report('other') does nothing", () => {
    const rot = createRotation([entry1, entry2], 100);
    const result = rot.report('other');
    assert.deepStrictEqual(result, { switched: false });
  });

  test('wraps around to next entry after exhausting entries', () => {
    const rot = createRotation([entry1, entry2, entry3], 100);
    // Each switch requires 2 timeouts
    rot.report('timeout'); // 1st timeout, streak=1
    rot.report('timeout'); // 2nd timeout, switch to entry2
    rot.report('timeout'); // 1st timeout at entry2, streak=1
    rot.report('timeout'); // 2nd timeout at entry2, switch to entry3
    rot.report('timeout'); // 1st timeout at entry3, streak=1
    const result = rot.report('timeout'); // 2nd timeout at entry3, switch to entry1 (wrap)
    assert.strictEqual(result.switched, true);
    assert.strictEqual(result.from, entry3);
    assert.strictEqual(result.to, entry1);
    assert.strictEqual(result.reason, 'timeouts');
  });

  test('skips cooling entry when switching after timeout', () => {
    const rot = createRotation([entry1, entry2], 100);
    // First, set entry1 as cooling down (simulating a previous quota switch)
    const cooldownEnds = new Map<ModelEntry, number>();
    cooldownEnds.set(entry1, 200);
    (rot as unknown as { cooldownEnds: Map<ModelEntry, number> }).cooldownEnds = cooldownEnds;
    (rot as unknown as { currentOffset: number }).currentOffset = 0;

    // At time 100, entry1 is cooling until 200, entry2 is not cooling
    // Two timeouts should switch to entry2 (skipping entry1 which is cooling)
    rot.report('timeout'); // streak=1
    const result = rot.report('timeout'); // streak=2, switch to entry2
    assert.strictEqual(result.switched, true);
    assert.strictEqual(result.from, entry1);
    assert.strictEqual(result.to, entry2);
  });

  test('cooldown expires allowing switch back', () => {
    const rot = createRotation([entry1, entry2], 1000);
    // Set entry1 cooldown to end at 500
    const cooldownEnds = new Map<ModelEntry, number>();
    cooldownEnds.set(entry1, 500);
    (rot as unknown as { cooldownEnds: Map<ModelEntry, number> }).cooldownEnds = cooldownEnds;

    // Now at time 1000, entry1's cooldown has expired
    rot.report('timeout'); // entry2 -> entry1 (cooldown expired)
    const result = rot.report('timeout');
    assert.strictEqual(result.switched, true);
    assert.strictEqual(result.from, entry1);
    assert.strictEqual(result.to, entry2);
  });

  test('all cooling picks the earliest cooldown end', () => {
    const rot = createRotation([entry1, entry2], 100);
    // Set entry1 cooldown to end at 500
    // Set entry2 cooldown to end at 300
    const cooldownEnds = new Map<ModelEntry, number>();
    cooldownEnds.set(entry1, 500);
    cooldownEnds.set(entry2, 300);
    (rot as unknown as { cooldownEnds: Map<ModelEntry, number> }).cooldownEnds = cooldownEnds;

    // At time 100, both cooling. entry2 ends at 300 (earlier)
    const result = rot.report('quota');
    assert.strictEqual(result.switched, true);
    assert.strictEqual(result.to, entry2);
  });

  test("ok resets timeout streak even when not switching", () => {
    const rot = createRotation([entry1, entry2], 100);
    rot.report('timeout');
    assert.strictEqual(
      (rot as unknown as { timeoutStreak: number }).timeoutStreak,
      1
    );
    rot.report('ok');
    assert.strictEqual(
      (rot as unknown as { timeoutStreak: number }).timeoutStreak,
      0
    );
  });

  test('current() returns correct entry after switches', () => {
    const rot = createRotation([entry1, entry2], 100);
    assert.strictEqual(rot.current(), entry1);
    rot.report('timeout');
    rot.report('timeout');
    assert.strictEqual(rot.current(), entry2);
  });

  test('timeout on same entry 3 times with single entry wraps to itself', () => {
    const rot = createRotation([entry1], 100);
    rot.report('timeout'); // 1st: streak=1, at entry1
    rot.report('timeout'); // 2nd: streak=2, switch to entry1 (only entry)
    const result = rot.report('timeout');
    // After 2 timeouts, we switched to entry1. 3rd timeout starts new streak.
    assert.strictEqual(result.switched, false);
    assert.strictEqual(rot.current(), entry1);
  });
});