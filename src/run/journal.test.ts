import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { runCaseSteps } from './journal.js';

test('durable journal runs 4 steps, recovers after failure at step 2, replays 1-2 and completes 3-4', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'backtrack-journal-'));
  const caseId = 'abc123456789';
  let sideEffectCount = 0;

  const stepsDefs = [
    {
      stepId: 'prosecute',
      handler: async () => {
        sideEffectCount++;
        return { result: { verdict: 'CONFIRMED' } };
      }
    },
    {
      stepId: 'fix',
      handler: async () => {
        sideEffectCount++;
        return { result: { fixed: true } };
      }
    },
    {
      stepId: 'witness',
      handler: async () => {
        sideEffectCount++;
        return { result: { safe: true } };
      }
    },
    {
      stepId: 'pr',
      handler: async () => {
        sideEffectCount++;
        return { result: { prNumber: 42 } };
      }
    }
  ];

  // Run 1: kill/throw after step 2 (simulated by failing or throwing in step 3)
  const faultyStepsDefs = [
    stepsDefs[0],
    stepsDefs[1],
    {
      stepId: 'witness',
      handler: async () => {
        sideEffectCount++;
        throw new Error('Simulated crash after step 2');
      }
    },
    stepsDefs[3]
  ];

  try {
    await runCaseSteps(tmp, caseId, faultyStepsDefs);
    assert.fail('Should have thrown error');
  } catch (err: any) {
    assert.match(err.message, /Simulated crash after step 2/);
  }

  // Side effect counter should be 3 (step 1, step 2, step 3 that failed)
  assert.strictEqual(sideEffectCount, 3);

  // Now re-run with the correct stepsDefs (so step 3 succeeds and step 4 runs)
  const receipt = await runCaseSteps(tmp, caseId, stepsDefs);

  // Steps 1 and 2 replayed (no side effect increment), steps 3 and 4 run once
  // So sideEffectCount should be 3 (from run 1 for steps 1,2,3) + 1 (step 3 re-run as new or replayed? Wait, step 3 failed in run 1, so its journal entry was failed/started, so step 3 re-runs once. Steps 1 and 2 were succeeded, so they replayed without calling handler).
  // Let's verify sideEffectCount: step 1 (1), step 2 (2), step 3 failed (3). Re-run: step 1 replayed (+0), step 2 replayed (+0), step 3 runs successfully (+1), step 4 runs (+1). Total = 5.
  assert.strictEqual(receipt.steps.length, 4);
  assert.strictEqual(receipt.steps[0].status, 'succeeded');
  assert.strictEqual(receipt.steps[0].replayed, true);
  assert.strictEqual(receipt.steps[1].status, 'succeeded');
  assert.strictEqual(receipt.steps[1].replayed, true);
  assert.strictEqual(receipt.steps[2].status, 'succeeded');
  assert.strictEqual(receipt.steps[3].status, 'succeeded');
  assert.strictEqual(sideEffectCount, 5, 'finished steps must not run again after a crash');

  // Check night.log for RESUMED message
  const logContent = fs.readFileSync(path.join(tmp, 'night.log'), 'utf-8');
  assert.match(logContent, /RESUMED case=abc123456789 at step=witness skipped=2/);

  fs.rmSync(tmp, { recursive: true, force: true });
});

