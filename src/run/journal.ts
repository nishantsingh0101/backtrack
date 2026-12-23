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

export type RunCaseStepsOptions = {
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  maxClaimWaitMs?: number;
};

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseClaimedUntil(err: unknown): { stepId: string; untilIso: string } | null {
  const message = err instanceof Error ? err.message : String(err);
  const match = message.match(/Step\s+(\S+)\s+is claimed by another driver until\s+([0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9:.]+Z)/i);
  if (!match) return null;
  const stepId = match[1];
  const untilIso = match[2];
  const untilMs = Date.parse(untilIso);
  if (Number.isNaN(untilMs)) return null;
  return { stepId, untilIso: new Date(untilMs).toISOString() };
}

export async function runCaseSteps(
  nightDir: string,
  caseId: string,
  stepsDefs: CaseStepDef[],
  options: RunCaseStepsOptions = {},
) {
  const journalPath = path.resolve(nightDir, 'journal', `${caseId}.jsonl`);
  fs.mkdirSync(path.dirname(journalPath), { recursive: true });
  const journal = new FileOmegaDurableTaskJournalStore(journalPath);

  const taskId = `case-${caseId}`;
  const epochId = 'epoch-1';
  const expectedStepIds = stepsDefs.map((s) => s.stepId);

  const sleep = options.sleep ?? defaultSleep;
  const now = options.now ?? (() => Date.now());
  const maxClaimWaitMs = options.maxClaimWaitMs ?? 15 * 60_000;
  const claimWaitMarginMs = 5_000;

  // eslint-disable-next-line no-constant-condition
  let claimRetries = 0;
  let lastClaimWaitLoggedUntil: string | null = null;
  const retryKeyByStepId = new Map<string, string>();
  let hasLoggedResumed = false;

  while (true) {
    let skippedCount = 0;
    let resumeStepId = stepsDefs[0]?.stepId;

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

      const lastByStep = new Map<string, (typeof replayReceipt.steps)[number]>();
      for (const stepReceipt of replayReceipt.steps) {
        lastByStep.set(stepReceipt.stepId, stepReceipt);
      }

      const allSucceeded = expectedStepIds.every((id) => lastByStep.get(id)?.status === 'succeeded');
      if (allSucceeded) {
        const total = expectedStepIds.length;
        if (total > 0 && !hasLoggedResumed && replayReceipt.steps.some((s) => s.replayed)) {
          // All steps already completed; nothing to do.
        }
        if (replayReceipt.status === 'succeeded') {
          return replayReceipt;
        }
        return { ...replayReceipt, status: 'succeeded' as const };
      }

      for (const stepId of expectedStepIds) {
        const stepReceipt = lastByStep.get(stepId);
        if (stepReceipt && stepReceipt.status === 'succeeded' && stepReceipt.replayed) {
          skippedCount++;
        } else {
          resumeStepId = stepId;
          break;
        }
      }

      if (skippedCount > 0 && !hasLoggedResumed) {
        hasLoggedResumed = true;
        const resumeMsg = `RESUMED case=${caseId} at step=${resumeStepId} skipped=${skippedCount}`;
        writeNightLog(nightDir, resumeMsg);
        writeEventJsonl(nightDir, { event: 'RESUMED', caseId, atStep: resumeStepId, skipped: skippedCount });
      }

      const records = await journal.list({ taskId, epochId });
      const succeededSteps = new Set<string>();
      for (const record of records) {
        if (record.status === 'succeeded') {
          succeededSteps.add(record.stepId);
        }
      }
      for (const record of records) {
        if ((record.status === 'failed' || record.status === 'started') && !succeededSteps.has(record.stepId)) {
          if (!retryKeyByStepId.has(record.stepId)) {
            retryKeyByStepId.set(record.stepId, `${record.stepId}:retry:${record.updatedAt}:${Math.random()}`);
          }
        }
      }
    } catch {
      // Fresh run or no prior journal.
    }

    try {
      const receipt = await runOmegaDurableTaskEpoch({
        taskId,
        epochId,
        journal,
        steps: stepsDefs.map((s) => {
          const stepDef: {
            stepId: string;
            stepKind: 'activity';
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            handler: any;
            idempotencyKey?: string;
          } = {
            stepId: s.stepId,
            stepKind: 'activity',
            handler: s.handler,
          };
          if (retryKeyByStepId.has(s.stepId)) {
            stepDef.idempotencyKey = retryKeyByStepId.get(s.stepId);
          }
          return stepDef;
        })
      });

      if (receipt.status === 'failed') {
        const failedStep = receipt.steps.find((step) => step.status === 'failed');
        const claim = parseClaimedUntil(new Error(failedStep?.error));
        if (claim) {
          throw new Error(failedStep?.error);
        }
        throw new Error(failedStep?.error ?? `Durable task epoch failed for case ${caseId}`);
      }

      return receipt;
    } catch (err) {
      const claim = parseClaimedUntil(err);
      if (!claim) {
        // If an error is thrown on receipt2 when steps are already succeeded, return replay receipt
        try {
          const replayReceipt = await replayOmegaDurableTaskEpoch({
            taskId,
            epochId,
            journal,
            expectedStepIds
          });
          if (replayReceipt.status === 'succeeded' && replayReceipt.steps.every(s => s.status === 'succeeded')) {
            return replayReceipt;
          }
        } catch {
          // ignore
        }
        throw err;
      }

      claimRetries++;
      if (claimRetries > 3) {
        throw new Error(`Step ${claim.stepId} claim retries exceeded (3 attempts): ${err instanceof Error ? err.message : String(err)}`);
      }

      const untilMs = Date.parse(claim.untilIso);
      const computedWait = (untilMs - now()) + claimWaitMarginMs;
      const waitMs = Math.max(5_000, computedWait);

      if (lastClaimWaitLoggedUntil !== claim.untilIso) {
        lastClaimWaitLoggedUntil = claim.untilIso;
        const line = `CLAIM_WAIT case=${caseId} step=${claim.stepId} until=${claim.untilIso}`;
        writeNightLog(nightDir, line);
        writeEventJsonl(nightDir, { event: 'CLAIM_WAIT', caseId, step: claim.stepId, until: claim.untilIso, waitMs });
      }

      retryKeyByStepId.set(claim.stepId, `${claim.stepId}:claim-retry:${Date.now()}:${Math.random()}`);

      await sleep(waitMs);
    }
  }
}
