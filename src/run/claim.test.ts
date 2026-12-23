import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { runCaseSteps } from './journal.js';

function mkTmpDir(prefix: string) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test('runCaseSteps waits for a claimed step lease, then runs it exactly once', async () => {
  const tmp = mkTmpDir('backtrack-claim-wait-');
  const caseId = 'claimcase001';
  const calls: string[] = [];

  const leaseUntil = new Date(Date.now() + 60_000).toISOString();
  let firstAttempt = true;

  const stepsDefs = [
    {
      stepId: 'prosecute',
      handler: async () => {
        calls.push('prosecute');
        return { result: { ok: true } };
      },
    },
    {
      stepId: 'fix',
      handler: async () => {
        calls.push('fix');
        if (firstAttempt) {
          firstAttempt = false;
          throw new Error(`Step fix is claimed by another driver until ${leaseUntil}; it was not executed. Retry after the claim lease ends, or reconcile the started record.`);
        }
        return { result: { fixed: true } };
      },
    },
    {
      stepId: 'witness',
      handler: async () => {
        calls.push('witness');
        return { result: { safe: true } };
      },
    },
  ];

  const sleeps: number[] = [];
  const sleep = async (ms: number) => { sleeps.push(ms); };

  try {
    const receipt = await runCaseSteps(tmp, caseId, stepsDefs, { sleep, now: () => Date.parse('2026-01-01T00:00:00Z') });
    assert.strictEqual(receipt.status, 'succeeded');
    assert.deepStrictEqual(calls, ['prosecute', 'fix', 'fix', 'witness']);
    assert.strictEqual(sleeps.length, 1);
    const expectedWait = (Date.parse(leaseUntil) - Date.parse('2026-01-01T00:00:00Z')) + 5000;
    assert.strictEqual(sleeps[0], expectedWait);

    const log = fs.readFileSync(path.join(tmp, 'night.log'), 'utf8');
    assert.match(log, new RegExp(`CLAIM_WAIT case=${caseId} step=fix until=`));
    assert.match(log, /RESUMED case=claimcase001 at step=fix skipped=1/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('runCaseSteps never reruns a completed step when a later step was claim-blocked', async () => {
  const tmp = mkTmpDir('backtrack-claim-no-rerun-');
  const caseId = 'claimcase002';
  const calls: string[] = [];
  const leaseUntil = '2026-01-01T00:10:00.000Z';
  let fixClaimed = true;

  const stepsDefs = [
    {
      stepId: 'prosecute',
      handler: async () => {
        calls.push('prosecute');
        return { result: { ok: true } };
      },
    },
    {
      stepId: 'fix',
      handler: async () => {
        calls.push('fix');
        if (fixClaimed) {
          fixClaimed = false;
          throw new Error(`Step fix is claimed by another driver until ${leaseUntil}; it was not executed. Retry after the claim lease ends.`);
        }
        return { result: { fixed: true } };
      },
    },
  ];

  const sleeps: number[] = [];
  try {
    const receipt = await runCaseSteps(tmp, caseId, stepsDefs, { sleep: async (ms) => { sleeps.push(ms); }, now: () => Date.parse('2026-01-01T00:00:00Z') });
    assert.strictEqual(receipt.status, 'succeeded');
    assert.deepStrictEqual(calls, ['prosecute', 'fix', 'fix']);
    assert.deepStrictEqual(sleeps, [10 * 60_000 + 5000]);

    const receipt2 = await runCaseSteps(tmp, caseId, stepsDefs, { sleep: async (ms) => { sleeps.push(ms); }, now: () => Date.parse('2026-01-01T00:00:00Z') });
    assert.strictEqual(receipt2.status, 'succeeded');
    assert.deepStrictEqual(sleeps, [10 * 60_000 + 5000]);
    assert.deepStrictEqual(calls, ['prosecute', 'fix', 'fix']);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
