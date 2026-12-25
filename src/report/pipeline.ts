import fs from "node:fs/promises";

export type StepStatus = "done" | "failed" | "skipped" | "not-reached";

interface JournalRecord {
  stepId?: unknown;
  status?: unknown;
  result?: unknown;
}

function asRecord(value: unknown): JournalRecord | null {
  if (!value || typeof value !== "object") return null;
  return value as JournalRecord;
}

function deriveStatus(status: string, result: unknown): StepStatus {
  if (status === "failed") return "failed";
  if (status === "succeeded") {
    if (result && typeof result === "object" && (result as Record<string, unknown>).skipped === true) {
      return "skipped";
    }
    return "done";
  }
  // started or any other non-terminal status means this step did not complete.
  return "not-reached";
}

/**
 * Reads an Omega durable journal JSONL file and returns a map of stepId to the
 * last derived status for that step. Unparsable lines are ignored.
 */
export async function readJournalSteps(journalPath: string): Promise<Map<string, StepStatus>> {
  let content: string;
  try {
    content = await fs.readFile(journalPath, "utf8");
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === "ENOENT") return new Map();
    throw err;
  }

  const out = new Map<string, StepStatus>();
  const lines = content.split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.length === 0) continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      // Ignore unparsable lines.
      continue;
    }
    const rec = asRecord(parsed);
    if (!rec) continue;
    if (typeof rec.stepId !== "string" || rec.stepId.length === 0) continue;
    if (typeof rec.status !== "string" || rec.status.length === 0) continue;
    out.set(rec.stepId, deriveStatus(rec.status, rec.result));
  }
  return out;
}

export interface PipelineStepDef {
  label: string;
  stepIds: string[];
  stepLabel: string;
}

export const PIPELINE_STEPS: PipelineStepDef[] = [
  { label: "Scout", stepIds: [], stepLabel: "scout" },
  { label: "Prosecutor", stepIds: ["prosecute"], stepLabel: "prosecute" },
  { label: "Fixer desk", stepIds: ["fix"], stepLabel: "fix" },
  { label: "Witness", stepIds: ["witness"], stepLabel: "witness" },
  { label: "Gatekeeper", stepIds: ["pr", "gate"], stepLabel: "pr, gate" },
  { label: "Reporter", stepIds: ["report"], stepLabel: "report" },
];

function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function statusText(status: StepStatus): string {
  switch (status) {
    case "done":
      return "Done";
    case "failed":
      return "Failed";
    case "skipped":
      return "Skipped";
    case "not-reached":
      return "Not reached";
    default:
      return "Not reached";
  }
}

function statusClass(status: StepStatus): string {
  switch (status) {
    case "done":
      return "pipeline-status-done";
    case "failed":
      return "pipeline-status-failed";
    case "skipped":
      return "pipeline-status-skipped";
    case "not-reached":
      return "pipeline-status-not-reached";
    default:
      return "pipeline-status-not-reached";
  }
}

function statusIcon(status: StepStatus): string {
  // Text marker for accessibility / non-colour cues.
  switch (status) {
    case "done":
      return "[ok]";
    case "failed":
      return "[x]";
    case "skipped":
      return "[skip]";
    case "not-reached":
      return "[--]";
    default:
      return "[--]";
  }
}

function combineGatekeeperStatus(statuses: Map<string, StepStatus>): StepStatus {
  const pr = statuses.get("pr");
  const gate = statuses.get("gate");
  // If either failed, failed. If either not reached, not reached (unless other failed).
  // If both skipped, skipped. If both done, done. If one done and other skipped, done (partial) but prefer explicit.
  const values = [pr, gate].filter((v): v is StepStatus => v !== undefined);
  if (values.length === 0) return "not-reached";
  if (values.some((v) => v === "failed")) return "failed";
  if (values.some((v) => v === "not-reached")) return "not-reached";
  if (values.every((v) => v === "skipped")) return "skipped";
  if (values.every((v) => v === "done" || v === "skipped")) return "done";
  return "not-reached";
}

export function renderPipelineStrip(statuses: Map<string, StepStatus>, opts?: { decision?: string }): string {
  // Pre-compute statuses per box, enforcing "not reached after failure" rule.
  // Reporter is derived from the case decision (not a journal step) and is not
  // blocked by earlier pipeline failures.
  const resolved: StepStatus[] = [];
  let blocked = false;
  for (const step of PIPELINE_STEPS) {
    let status: StepStatus;
    if (step.stepIds.length === 0) {
      // Scout: done when the case exists.
      status = "done";
      resolved.push(status);
      continue;
    }
    if (step.label === "Reporter") {
      // Reporter is not a journal step; it is done when the case has a final decision.
      const decision = opts?.decision;
      const final = typeof decision === "string" && decision.length > 0 && decision !== "pending" && decision !== "in_progress";
      status = final ? "done" : "not-reached";
      resolved.push(status);
      continue;
    }
    if (blocked) {
      resolved.push("not-reached");
      continue;
    }
    if (step.stepIds.length === 1) {
      status = statuses.get(step.stepIds[0]) ?? "not-reached";
    } else {
      status = combineGatekeeperStatus(statuses);
    }
    resolved.push(status);
    if (status === "failed") {
      blocked = true;
    }
  }

  const boxes = PIPELINE_STEPS.map((step, index) => {
    const status = resolved[index];
    const label = statusText(status);
    return `<li class="pipeline-strip-step ${statusClass(status)}">
  <p class="pipeline-strip-agent">${esc(step.label)}</p>
  <p class="pipeline-strip-stepid"><span class="pipeline-strip-stepid-label">Step</span> <code>${esc(step.stepLabel)}</code></p>
  <p class="pipeline-strip-status" aria-label="Status: ${esc(label)}"><span class="pipeline-strip-status-icon" aria-hidden="true">${esc(statusIcon(status))}</span> <span class="pipeline-strip-status-text">${esc(label)}</span></p>
</li>`;
  }).join("\n");

  return `<section class="pipeline-strip" aria-label="Agent pipeline">
  <div class="pipeline-strip-head">
    <p class="kicker">Agent pipeline</p>
    <p class="pipeline-strip-note">Each box shows the agent, the step id, and the last recorded status for this case.</p>
  </div>
  <ol class="pipeline-strip-list">
${boxes}
  </ol>
</section>`;
}

export function nightLabel(night: string): string {
  if (night === "2026-12-23") {
    return "Official run (submitted)";
  }
  if (night > "2026-12-23") {
    return "After the submission deadline";
  }
  return "";
}
