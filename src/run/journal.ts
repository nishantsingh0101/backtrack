import path from 'node:path';
import fs from 'node:fs';
import {
  runOmegaDurableTaskEpoch,
  FileOmegaDurableTaskJournalStore,
  planOmegaDurableTaskRecovery,
  replayOmegaDurableTaskEpoch
} from '@future-agi/omega-core';
import { writeNightLog, writeEventJsonl } from './log.js';

type CaseStepDef = {
  stepId: string;
  handler: (ctx: unknown) => Promise<unknown>;
};

export async function runCaseSteps(nightDir: string, caseId: string, stepsDefs: CaseStepDef[]) {
  const journalPath = path.resolve(nightDir, 'journal', `${caseId}.jsonl`);
  fs.mkdirSync(path.dirname(journalPath), { recursive: true });
  const journal = new FileOmegaDurableTaskJournalStore(journalPath);

  const taskId = `case-${caseId}`;
  const epochId = 'epoch-1';
  const expectedStepIds = stepsDefs.map((s) => s.stepId);

  // Check recovery plan first if journal exists and has records.
  let skippedCount = 0;
  let resumeStepId = stepsDefs[0]?.stepId;
  const retryKeyByStepId = new Map<string, string>();

  try {
    await planOmegaDurableTaskRecovery({
      taskId,
      epochId,
      journal,
      expectedStepIds
    });

    const replayReceipt = await replayOmegaDurableTaskEpoch({
      taskId,
      epochId,
      journal,
      expectedStepIds
    });

    for (const stepReceipt of replayReceipt.steps) {
      if (stepReceipt.status === 'succeeded' && stepReceipt.replayed) {
        skippedCount++;
      } else {
        resumeStepId = stepReceipt.stepId;
        break;
      }
    }

    if (skippedCount > 0) {
      const resumeMsg = `RESUMED case=${caseId} at step=${resumeStepId} skipped=${skippedCount}`;
      writeNightLog(nightDir, resumeMsg);
      writeEventJsonl(nightDir, { event: 'RESUMED', caseId, atStep: resumeStepId, skipped: skippedCount });
    }

    // A failed activity record cannot transition back to started. Retry failed steps
    // under a fresh idempotency key so the handler runs again while succeeded steps replay.
    const records = await journal.list({ taskId, epochId });
    for (const record of records) {
      if (record.status === 'failed') {
        retryKeyByStepId.set(record.stepId, `${record.stepId}:retry:${record.updatedAt}`);
      }
    }
  } catch {
    // Fresh run or no prior journal.
  }

  const receipt = await runOmegaDurableTaskEpoch({
    taskId,
    epochId,
    journal,
    steps: stepsDefs.map((s) => ({
      stepId: s.stepId,
      stepKind: 'activity' as const,
      ...(retryKeyByStepId.has(s.stepId) ? { idempotencyKey: retryKeyByStepId.get(s.stepId) } : {}),
      // Cast: our handlers return { result: ... } which satisfies omega-core at runtime.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      handler: s.handler as any,
    }))
  });

  if (receipt.status === 'failed') {
    const failedStep = receipt.steps.find((step) => step.status === 'failed');
    throw new Error(failedStep?.error ?? `Durable task epoch failed for case ${caseId}`);
  }

  return receipt;
}

