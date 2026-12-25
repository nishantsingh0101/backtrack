export type NightStatus = "success" | "in_progress" | "error" | "permission" | "empty";

export interface ReportTarget {
  repo: string;
  sonarProjectKey: string;
}

export interface ReportError {
  agent: string;
  message: string;
  resumeCommand: string;
}

export interface ReportPermission {
  agent: string;
  missing: string;
  fix: string;
}

export interface ReportCounts {
  found: number;
  confirmed: number;
  merged: number;
  needsYou: number;
  notReproduced: number;
  failed: number;
}

export interface ReportWorst {
  caseId: string;
  inputLength: number;
  beforeMs: number;
  afterMs: number;
}

export interface GrowthPoint {
  len: number;
  ms: number;
}

export interface Reachability {
  label: "user-input" | "internal" | "unknown";
  reason: string;
}

export interface Equivalence {
  verdict: "equivalent" | "different" | "unprovable";
  examples: string[];
  reason: string;
}

export interface CasePullRequest {
  number: number;
  url: string;
}

export interface ReportCase {
  id: string;
  repo: string;
  file: string;
  line: number;
  sonarRule: string;
  sonarIssueKey: string;
  before: string;
  after: string;
  attackLength: number;
  beforeMs: number;
  afterMs: number;
  growth: GrowthPoint[];
  reachability: Reachability;
  equivalence: Equivalence;
  tests: "pass" | "fail" | "skipped";
  gate: "OK" | "ERROR" | "NONE";
  decision: "merged" | "needs-human" | "failed" | "not-reproduced" | "pending";
  reasons: string[];
  pr?: CasePullRequest;
  tirionSessionId: string;
  tirionAttempts: number;
  evidenceDir: string;
  refixRounds?: number;
  decidedAt?: string;
  models?: string[];
  costUsd?: number;
}

export interface ReportEvent {
  at: string;
  kind: "resumed" | "failure" | "retry" | "crash" | "note";
  caseId: string;
  text: string;
}

export interface NightBudget {
  night?: number;
  case?: number;
}

export interface NightReport {
  night: string;
  status: NightStatus;
  startedAt: string;
  endedAt?: string;
  shiftHours: number;
  until?: string;
  targets: ReportTarget[];
  error?: ReportError;
  permission?: ReportPermission;
  counts: ReportCounts;
  worst?: ReportWorst;
  cases: ReportCase[];
  events: ReportEvent[];
  costUsd: number;
  budget?: NightBudget;
  maxUsdPerNight?: number;
  maxUsdPerCase?: number;
  tirionAttempts?: number;
}
