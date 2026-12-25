import fs from 'node:fs';
import path from 'node:path';
import { runCaseSteps } from './journal.js';
import { writeNightLog, writeEventJsonl } from './log.js';
import { writeMorningReport } from '../report/site.js';
import { decide } from '../gate/decide.js';
import { scout, prosecute, witness } from '../agents/index.js';
import { fixWithTirion } from '../fixer/index.js';
import { GitClient, HookBlockedError } from '../git/client.js';
import { SonarClient } from '../sonar/client.js';
import type { Case } from '../cases/model.js';
import type { NightReport, ReportCase, ReportEvent, ReportCounts } from '../report/types.js';
import { withNetworkRetry, isTransientError, isNetworkError, NetworkRetryDeadlineError, type RetryOptions } from './retry.js';
import { refixReason, maxRefixRounds, buildRetryFacts } from './refix.js';
import { classifyOutcome, ModelRotation, type ModelEntry, validateModels } from '../fixer/models.js';
import type { FixInput } from '../fixer/index.js';

type TargetConfig = { repo: string; branch?: string; sonarProjectKey: string; testCmd?: string; localPath?: string };

type Config = {
  targets: TargetConfig[];
  attackTimeoutMs: number;
  slowMs: number;
  fixedMs: number;
  fuzzCount: number;
  models?: ModelEntry[];
  refixRounds?: number;
  worktreesRoot?: string;
  watchIntervalMinutes?: number;
  maxUsdPerNight?: number;
  maxUsdPerCase?: number;
};

function readPositiveNumber(v: unknown, name: string): number | undefined {
  if (v === undefined || v === null) return undefined;
  if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) {
    throw new Error(name + ' must be a number > 0');
  }
  return v;
}

export function loadConfig(configPath: string): Config {
  const raw = JSON.parse(fs.readFileSync(configPath, 'utf8')) as Partial<Config & { models?: unknown; refixRounds?: unknown; maxUsdPerNight?: unknown; maxUsdPerCase?: unknown }>;
  return {
    targets: raw.targets ?? [],
    attackTimeoutMs: raw.attackTimeoutMs ?? 2000,
    slowMs: raw.slowMs ?? 100,
    fixedMs: raw.fixedMs ?? 10,
    fuzzCount: raw.fuzzCount ?? 20000,
    models: validateModels(raw.models),
    refixRounds: typeof raw.refixRounds === 'number' ? raw.refixRounds : undefined,
    worktreesRoot: typeof raw.worktreesRoot === 'string' && raw.worktreesRoot.trim() ? raw.worktreesRoot : undefined,
    watchIntervalMinutes: typeof raw.watchIntervalMinutes === 'number' && Number.isFinite(raw.watchIntervalMinutes) && raw.watchIntervalMinutes > 0
      ? raw.watchIntervalMinutes
      : 15,
    maxUsdPerNight: readPositiveNumber(raw.maxUsdPerNight, 'maxUsdPerNight'),
    maxUsdPerCase: readPositiveNumber(raw.maxUsdPerCase, 'maxUsdPerCase'),
  };
}

function nightName(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

function emptyCounts(): ReportCounts {
  return { found: 0, confirmed: 0, merged: 0, needsYou: 0, notReproduced: 0, failed: 0 };
}

function ensureReport(nightDir: string, night: string, targets: TargetConfig[], startedAt: string): NightReport {
  const reportPath = path.join(nightDir, 'report.json');
  if (fs.existsSync(reportPath)) {
    const report = JSON.parse(fs.readFileSync(reportPath, 'utf8')) as NightReport;
    return report;
  }
  const report: NightReport = {
    night,
    status: 'in_progress',
    startedAt,
    shiftHours: 0,
    targets: targets.map((t) => ({ repo: t.repo, sonarProjectKey: t.sonarProjectKey })),
    counts: emptyCounts(),
    cases: [],
    events: [],
    costUsd: 0,
  };
  fs.mkdirSync(nightDir, { recursive: true });
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
  return report;
}

function saveReport(nightDir: string, report: NightReport): void {
  fs.mkdirSync(nightDir, { recursive: true });
  fs.writeFileSync(path.join(nightDir, 'report.json'), JSON.stringify(report, null, 2));
}

function upsertCase(report: NightReport, entry: ReportCase): void {
  const idx = report.cases.findIndex((c) => c.id === entry.id);
  if (idx >= 0) report.cases[idx] = entry;
  else report.cases.push(entry);
}

function isPendingCase(c: ReportCase): boolean {
  return c.decision === 'pending';
}

function isConfirmedCase(c: ReportCase): boolean {
  return c.attackLength > 0 && c.decision !== 'not-reproduced' && c.decision !== 'pending';
}

function recomputeCounts(report: NightReport): void {
  const counts = emptyCounts();
  counts.found = report.cases.length;
  for (const c of report.cases) {
    if (c.decision === 'merged') counts.merged++;
    if (c.decision === 'needs-human') counts.needsYou++;
    if (c.decision === 'failed') counts.failed++;
    if (c.decision === 'not-reproduced') counts.notReproduced++;
    if (isConfirmedCase(c)) counts.confirmed++;
  }
  report.counts = counts;

  const confirmed = report.cases.filter(isConfirmedCase);
  if (confirmed.length === 0) {
    delete (report as Partial<NightReport>).worst;
    return;
  }
  let worst = confirmed[0];
  for (const c of confirmed) {
    if (c.beforeMs > worst.beforeMs) worst = c;
  }
  report.worst = {
    caseId: worst.id,
    inputLength: worst.attackLength,
    beforeMs: worst.beforeMs,
    afterMs: worst.afterMs,
  };
}

function addEvent(report: NightReport, event: ReportEvent): void {
  report.events.push(event);
}

function msToHours(startedAt: string, endedAt: string): number {
  const ms = new Date(endedAt).getTime() - new Date(startedAt).getTime();
  return Math.max(0, Math.round((ms / 36e5) * 10) / 10);
}

function untilDeadline(until: string | undefined, now = new Date()): Date | null {
  if (!until) return null;
  if (/^\d{2}:\d{2}$/.test(until)) {
    const [hh, mm] = until.split(':').map((n) => Number(n));
    const d = new Date(now);
    d.setHours(hh, mm, 0, 0);
    if (d.getTime() <= now.getTime()) d.setDate(d.getDate() + 1);
    return d;
  }
  const d = new Date(until);
  if (Number.isNaN(d.getTime())) throw new Error(`Invalid --until value: ${until}`);
  return d;
}

function safeError(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err);
}

function prMarker(caseId: string): string {
  return `<!-- backtrack:case=${caseId} -->`;
}

function prBody(c: Case, prosecution: any, witnessResult: any, gate: string, sessionId?: string): string {
  const growthRows = (prosecution?.growth ?? [])
    .map((g: { len: number; ms: number | 'timeout' }) => `| ${g.len} | ${g.ms} |`)
    .join('\n');
  const examples = (witnessResult?.equivalence?.examples ?? []).slice(0, 5);
  const exampleLines = examples.length > 0 ? examples.map((e: string) => `- \`${e}\``).join('\n') : '- (none)';
  return [
    prMarker(c.id),
    '## Backtrack: regex safety fix',
    '',
    `Case: \`${c.id}\``,
    `File: \`${c.file}:${c.line}\``,
    `Sonar rule: \`${c.sonarRule ?? 'n/a'}\``,
    `Sonar issue: \`${c.sonarIssueKey ?? 'n/a'}\``,
    '',
    '### Before / After',
    `- Before: \`${c.pattern}\``,
    `- After: \`${witnessResult?.newSource ?? c.pattern}\``,
    '',
    '### Attack',
    `- Attack length: ${prosecution?.attackLength ?? 0}`,
    `- Before timing: ${prosecution?.beforeMs ?? 'n/a'} ms`,
    `- After timing: ${witnessResult?.afterMs ?? 'n/a'} ms`,
    '',
    '### Growth curve',
    '| length | ms |',
    '|---:|---:|',
    growthRows || '| 0 | 0 |',
    '',
    '### Equivalence',
    `- Verdict: ${witnessResult?.equivalence?.verdict ?? 'unknown'}`,
    `- Reason: ${witnessResult?.equivalence?.reason ?? ''}`,
    '- Examples (changed outputs):',
    exampleLines,
    '',
    '### Tests / Gate',
    `- Tests: ${witnessResult?.testsPass === null ? 'skipped' : witnessResult?.testsPass ? 'pass' : 'fail'}`,
    `- SonarQube gate: ${gate}`,
    '',
    `Tirion session: ${sessionId ?? 'n/a'}`,
    '',
    'Evidence is attached in the run artifacts.',
  ].join('\n');
}

function repoNameFromRepo(repo: string): string {
  const parts = repo.replace(/\\/g, '/').split('/').filter(Boolean);
  return parts[parts.length - 1] ?? repo.replace(/[^a-zA-Z0-9._-]/g, '_');
}

function resolveTargetLocalPath(target: TargetConfig): string {
  const p = target.localPath ?? process.cwd();
  return path.resolve(p);
}

function resolveWorktreesRoot(config: Config, target: TargetConfig): string {
  if (config.worktreesRoot && config.worktreesRoot.trim()) {
    return path.resolve(config.worktreesRoot);
  }
  const local = resolveTargetLocalPath(target);
  return path.join(path.dirname(local), '.worktrees');
}

function computeWorktreeDir(config: Config, target: TargetConfig, caseId: string): string {
  const root = resolveWorktreesRoot(config, target);
  return path.join(root, repoNameFromRepo(target.repo), caseId);
}

function copyTirionArtifacts(worktreeDir: string, caseId: string, caseDirAbs: string): void {
  const srcCaseDir = path.join(worktreeDir, '.backtrack', 'cases', caseId);
  if (!fs.existsSync(srcCaseDir)) return;

  const destResult = path.join(caseDirAbs, 'tirion-result.json');
  const srcResult = path.join(srcCaseDir, 'tirion-result.json');
  if (fs.existsSync(srcResult) && !fs.existsSync(destResult)) {
    fs.copyFileSync(srcResult, destResult);
  }

  const entries = fs.readdirSync(srcCaseDir, { withFileTypes: true });
  for (const ent of entries) {
    if (!ent.isDirectory()) continue;
    if (!/^attempt-\d+$/.test(ent.name)) continue;
    const srcAttemptDir = path.join(srcCaseDir, ent.name);
    const destAttemptDir = path.join(caseDirAbs, ent.name);
    fs.mkdirSync(destAttemptDir, { recursive: true });
    const taskSrc = path.join(srcAttemptDir, 'tirion-task.md');
    const taskDest = path.join(destAttemptDir, 'tirion-task.md');
    if (fs.existsSync(taskSrc) && !fs.existsSync(taskDest)) {
      fs.copyFileSync(taskSrc, taskDest);
    }
  }
}

function ensureTargetRepoReady(target: TargetConfig, nightDir: string, createGit?: (opts: { cwd?: string }) => GitClient): GitClient {
  const localPath = resolveTargetLocalPath(target);
  const git = (createGit ?? ((opts: { cwd?: string }) => new GitClient(opts)))({ cwd: localPath });
  const branch = target.branch ?? 'main';
  git.fetch('origin');
  try {
    git.checkout(branch);
  } catch {
    // If checkout fails (e.g. detached or missing local branch), try creating/resetting from origin.
    git.runGit(['checkout', '-B', branch, `origin/${branch}`]);
  }
  git.runGit(['reset', '--hard', `origin/${branch}`]);
  writeNightLog(nightDir, `TARGET_READY repo=${target.repo} path=${localPath} branch=${branch}`);
  return git;
}

export function resolveNodeModulesLinkTarget(targetLocalPath: string): string | null {
  const targetNodeModules = path.join(targetLocalPath, 'node_modules');
  if (!fs.existsSync(targetNodeModules)) {
    return null;
  }
  try {
    return fs.realpathSync(targetNodeModules);
  } catch {
    return targetNodeModules;
  }
}

export function ensureWorktreeDependencies(targetLocalPath: string, worktreeDir: string, nightDir: string, caseId: string): void {
  const linkTarget = resolveNodeModulesLinkTarget(targetLocalPath);
  const worktreeNodeModules = path.join(worktreeDir, 'node_modules');
  if (!linkTarget) return;
  if (fs.existsSync(worktreeNodeModules)) return;
  try {
    const stat = fs.lstatSync(linkTarget);
    // Use a junction for directories on Windows; also fine for dir symlinks elsewhere.
    const type = stat.isDirectory() ? 'junction' : 'file';
    fs.symlinkSync(linkTarget, worktreeNodeModules, type);
    writeNightLog(nightDir, `WORKTREE_DEPS case=${caseId} linked=node_modules`);
  } catch (err) {
    // Best-effort: tests may still pass without deps (e.g. no deps needed) or fail later with a clear error.
    const msg = err instanceof Error ? err.message : String(err);
    writeNightLog(nightDir, `WORKTREE_DEPS_WARN case=${caseId} error=${msg}`);
  }
}

export function removeWorktreeNodeModulesLink(worktreeDir: string): void {
  const worktreeNodeModules = path.join(worktreeDir, 'node_modules');
  let stat: fs.Stats;
  try {
    stat = fs.lstatSync(worktreeNodeModules);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === 'ENOENT') {
      return;
    }
    throw err;
  }

  if (!stat.isSymbolicLink()) {
    return;
  }

  // Remove only the link itself. Never use recursive deletion on a link path.
  try {
    fs.unlinkSync(worktreeNodeModules);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    // On Windows, junctions may require rmdir (without recursive) instead of unlink.
    if (code === 'EPERM' || code === 'EISDIR' || code === 'UNKNOWN') {
      fs.rmdirSync(worktreeNodeModules);
      return;
    }
    throw err;
  }
}

function ensureCaseWorktree(targetGit: GitClient, config: Config, target: TargetConfig, caseId: string, nightDir: string): string {
  const worktreeDir = computeWorktreeDir(config, target, caseId);
  const branch = `backtrack/${caseId}`;
  const base = `origin/${target.branch ?? 'main'}`;
  const existed = fs.existsSync(worktreeDir);
  targetGit.worktreeAdd(worktreeDir, branch, base);
  const targetLocalPath = resolveTargetLocalPath(target);
  ensureWorktreeDependencies(targetLocalPath, worktreeDir, nightDir, caseId);
  if (!existed) {
    writeNightLog(nightDir, `WORKTREE_READY case=${caseId} path=${worktreeDir}`);
  }
  return worktreeDir;
}

function cleanupWorktree(targetGit: GitClient, worktreeDir: string): void {
  try {
    removeWorktreeNodeModulesLink(worktreeDir);
  } catch {
    // Best-effort: removal of the link must not block worktree cleanup.
  }
  try {
    targetGit.worktreeRemove(worktreeDir);
  } catch {
    // Best-effort cleanup; keep branch as required.
  }
}

function isDrillMode(): boolean {
  return process.env.BACKTRACK_DRILL === '1';
}

function isSimulateMode(): boolean {
  return process.env.BACKTRACK_SIMULATE === '1';
}

function describeFixFailure(fix: { outcome: string; error?: string; exitCode: number }): string {
  const hay = `${fix.outcome} ${fix.error ?? ''}`.toLowerCase();
  if (hay.includes('permission') && (hay.includes('denied') || hay.includes('cancel'))) {
    return 'Tirion did not produce a fix (cancelled after a permission request)';
  }
  if (hay.includes('timeout') || fix.exitCode === 143) {
    return 'Tirion did not produce a fix (timeout)';
  }
  if (fix.error && fix.error.trim().length > 0) {
    const detail = fix.error.trim().replace(/\s+/g, ' ').slice(0, 200);
    return `Tirion did not produce a fix (${detail})`;
  }
  if (fix.outcome && fix.outcome.trim().length > 0 && fix.outcome !== 'ok') {
    return `Tirion did not produce a fix (${fix.outcome.trim()})`;
  }
  return 'Tirion did not produce a fix';
}

async function maybeSleepForDrill(stepId: string, sleep: (ms: number) => Promise<void> = defaultSleep): Promise<void> {
  if (!isDrillMode()) return;
  if (stepId === 'witness') {
    // Signal that we are inside witness, then wait to be killed.
    writeNightLog(process.env.BACKTRACK_DRILL_NIGHT_DIR ?? process.cwd(), 'DRILL_IN_WITNESS');
    await sleep(3000);
  }
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export type RunNightDeps = {
  now?: () => Date;
  sleep?: (ms: number) => Promise<void>;
  scout?: typeof scout;
  prosecute?: typeof prosecute;
  witness?: typeof witness;
  fixWithTirion?: typeof fixWithTirion;
  createSonar?: (opts: { token?: string }) => SonarClient;
  createGit?: (opts: { cwd?: string }) => GitClient;
  writeMorningReport?: typeof writeMorningReport;
};

export function isTransientCaseFailure(err: unknown): boolean {
  return isTransientError(err);
}

export async function runNight(opts: {
  configPath: string;
  until?: string;
  maxCases?: number;
  dryRun?: boolean;
}, deps: RunNightDeps = {}): Promise<void> {
  const config = loadConfig(opts.configPath);
  const dryRun = opts.dryRun ?? false;
  const nowFn = deps.now ?? (() => new Date());
  const sleepFn = deps.sleep ?? defaultSleep;
  const scoutFn = deps.scout ?? scout;
  const prosecuteFn = deps.prosecute ?? prosecute;
  const witnessFn = deps.witness ?? witness;
  const fixFn = deps.fixWithTirion ?? fixWithTirion;
  const writeReportFn = deps.writeMorningReport ?? writeMorningReport;
  const startedAtDate = nowFn();
  const startedAt = startedAtDate.toISOString();
  const night = process.env.BACKTRACK_NIGHT ?? nightName(startedAtDate);
  const nightDir = path.resolve(process.cwd(), 'runs', night);
  fs.mkdirSync(nightDir, { recursive: true });
  if (isDrillMode()) process.env.BACKTRACK_DRILL_NIGHT_DIR = nightDir;

  const pidPath = path.join(nightDir, 'run.pid');
  fs.writeFileSync(pidPath, String(process.pid), 'utf-8');

  const report = ensureReport(nightDir, night, config.targets, startedAt);
  report.status = 'in_progress';
  if (config.maxUsdPerNight !== undefined || config.maxUsdPerCase !== undefined) {
    report.budget = {
      ...(config.maxUsdPerNight !== undefined ? { night: config.maxUsdPerNight } : {}),
      ...(config.maxUsdPerCase !== undefined ? { case: config.maxUsdPerCase } : {}),
    };
  }
  // Keep legacy fields in sync for older readers.
  if (config.maxUsdPerNight !== undefined) report.maxUsdPerNight = config.maxUsdPerNight;
  if (config.maxUsdPerCase !== undefined) report.maxUsdPerCase = config.maxUsdPerCase;
  saveReport(nightDir, report);
  writeNightLog(nightDir, `NIGHT_START night=${night} dryRun=${dryRun}`);
  writeEventJsonl(nightDir, { event: 'NIGHT_START', night, dryRun });

  const deadline = untilDeadline(opts.until, startedAtDate);
  const sonar = (deps.createSonar ?? ((o: { token?: string }) => new SonarClient(o)))({ token: process.env.SONAR_TOKEN }) as SonarClient;
  const targetGitClients = new Map<string, GitClient>();
  let processed = 0;
  const retryOptsBase: RetryOptions = { sleep: sleepFn, now: () => nowFn().getTime(), deadline, nightDir };
  const maxTransientRetries = 2;
  const rotation = config.models ? new ModelRotation(config.models) : undefined;
  const onModelSwitch = (info: { from: ModelEntry; to: ModelEntry; reason: 'quota' | 'timeouts' }) => {
    if (!rotation) return;
    writeNightLog(nightDir, `MODEL_SWITCH from=${rotation.label(info.from)} to=${rotation.label(info.to)} reason=${info.reason}`);
    writeEventJsonl(nightDir, { event: 'MODEL_SWITCH', from: rotation.label(info.from), to: rotation.label(info.to), reason: info.reason });
  };

  const getTargetGit = async (target: TargetConfig): Promise<GitClient> => {
    const key = resolveTargetLocalPath(target);
    const existing = targetGitClients.get(key);
    if (existing) return existing;
    const created = await withNetworkRetry(() => ensureTargetRepoReady(target, nightDir, deps.createGit), retryOptsBase);
    targetGitClients.set(key, created);
    return created;
  };

  const retryOpts = (): RetryOptions => ({ ...retryOptsBase, deadline, nightDir });

  const saveAndRender = async (): Promise<void> => {
    saveReport(nightDir, report);
    await writeReportFn(nightDir).catch(() => undefined);
  };

  const ensureCaseEntry = (c: Case): ReportCase => {
    const caseEvidenceDir = path.join('runs', night, 'cases', c.id);
    const existing = report.cases.find((x) => x.id === c.id);
    if (existing) {
      existing.sonarRule = existing.sonarRule || c.sonarRule || 'S5852/S8786';
      existing.sonarIssueKey = existing.sonarIssueKey || c.sonarIssueKey || '';
      existing.evidenceDir = existing.evidenceDir || caseEvidenceDir;
      return existing;
    }
    const entry: ReportCase = {
      id: c.id, repo: c.repo, file: c.file, line: c.line,
      sonarRule: c.sonarRule ?? 'S5852/S8786',
      sonarIssueKey: c.sonarIssueKey ?? '',
      before: c.pattern, after: c.pattern,
      attackLength: 0, beforeMs: 0, afterMs: 0, growth: [],
      reachability: { label: 'unknown', reason: 'not analyzed' },
      equivalence: { verdict: 'unprovable', examples: [], reason: 'not analyzed' },
      tests: 'skipped', gate: 'NONE', decision: 'pending', reasons: [],
      tirionSessionId: '', tirionAttempts: 0, evidenceDir: caseEvidenceDir,
    };
    upsertCase(report, entry);
    return entry;
  };

  const transientAttempts = new Map<string, number>();
  const doneCases = new Set<string>();
  const allKnownCases = new Map<string, Case>();
  let tickNumber = 0;

  const shouldStop = (): boolean => !!(deadline && nowFn().getTime() >= deadline.getTime());
  const markDeadlineStop = (): void => {
    if (deadline) writeNightLog(nightDir, `NIGHT_STOP reason=until deadline=${deadline.toISOString()}`);
  };
  const nightBudgetExceeded = (): boolean => config.maxUsdPerNight !== undefined && report.costUsd >= config.maxUsdPerNight;
  const markBudgetStop = (): void => {
    writeNightLog(nightDir, `NIGHT_STOP reason=budget spent=${report.costUsd.toFixed(2)} cap=${(config.maxUsdPerNight ?? 0).toFixed(2)}`);
  };
  const caseBudgetExceeded = (caseEntry: ReportCase): boolean =>
    config.maxUsdPerCase !== undefined && (caseEntry.costUsd ?? 0) > config.maxUsdPerCase;
  const markCaseBudget = (caseEntry: ReportCase): void => {
    const spent = caseEntry.costUsd ?? 0;
    const cap = config.maxUsdPerCase ?? 0;
    caseEntry.decision = 'needs-human';
    caseEntry.reasons = [`budget: case spent $${spent.toFixed(2)} of $${cap.toFixed(2)}`];
    caseEntry.decidedAt = nowFn().toISOString();
    upsertCase(report, caseEntry);
    recomputeCounts(report);
    writeDecided(caseEntry);
    writeNightLog(nightDir, `CASE_BUDGET case=${caseEntry.id} spent=${spent.toFixed(2)} cap=${cap.toFixed(2)}`);
    addEvent(report, { at: new Date().toISOString(), kind: 'note', caseId: caseEntry.id, text: `Case budget exceeded: spent $${spent.toFixed(2)} of $${cap.toFixed(2)}` });
  };
  const addFixCost = (fixResult: { costUsd?: number } | undefined, caseEntry: ReportCase): void => {
    const cost = typeof fixResult?.costUsd === 'number' && Number.isFinite(fixResult.costUsd) ? fixResult.costUsd : 0;
    if (cost <= 0) return;
    caseEntry.costUsd = (caseEntry.costUsd ?? 0) + cost;
    report.costUsd = (report.costUsd ?? 0) + cost;
  };

  const decidedCases = new Set<string>();
  const writeDecided = (caseEntry: ReportCase): void => {
    if (decidedCases.has(caseEntry.id)) return;
    decidedCases.add(caseEntry.id);
    const reasons = (caseEntry.reasons ?? []).join('; ').slice(0, 200);
    writeNightLog(nightDir, `DECIDED case=${caseEntry.id} decision=${caseEntry.decision} reasons=${reasons}`);
    writeEventJsonl(nightDir, { event: 'DECIDED', caseId: caseEntry.id, decision: caseEntry.decision, reasons: caseEntry.reasons ?? [] });
  };

  const runOneCase = async (c: Case): Promise<'done' | 'transient' | 'stopped'> => {
    if (shouldStop()) { markDeadlineStop(); return 'stopped'; }
    const caseEvidenceDir = path.join('runs', night, 'cases', c.id);
    const caseDirAbs = path.join(nightDir, 'cases', c.id);
    fs.mkdirSync(caseDirAbs, { recursive: true });
    const caseEntry = ensureCaseEntry(c);
    const fixNotOkOnResume =
      caseEntry.decision === 'failed' &&
      caseEntry.tirionAttempts > 0 &&
      caseEntry.after === caseEntry.before &&
      caseEntry.reasons.some((r) => r.startsWith('Tirion did not produce a fix'));
    if (caseEntry.decision === 'failed' && !fixNotOkOnResume) {
      caseEntry.decision = 'needs-human';
      caseEntry.reasons = [];
      caseEntry.decidedAt = nowFn().toISOString();
      upsertCase(report, caseEntry);
      writeDecided(caseEntry);
    }
    recomputeCounts(report);
    await saveAndRender();

    const state: {
      prosecution?: Awaited<ReturnType<typeof prosecute>>;
      fix?: Awaited<ReturnType<typeof fixWithTirion>>;
      witness?: Awaited<ReturnType<typeof witness>>;
      pr?: { number: number; url: string };
      gate?: 'OK' | 'ERROR' | 'NONE';
      decision?: ReturnType<typeof decide>;
    } = {};
    if (caseEntry.pr) state.pr = { ...caseEntry.pr };
    if (caseEntry.gate && caseEntry.gate !== 'NONE') state.gate = caseEntry.gate;
    if (caseEntry.after && caseEntry.after !== caseEntry.before) {
      state.fix = { ok: true, newSource: caseEntry.after, newFlags: c.flags, sessionId: caseEntry.tirionSessionId, outcome: 'fixed', exitCode: 0, attempts: caseEntry.tirionAttempts, changedFiles: [c.file] } as any;
    }
    if (caseEntry.attackLength > 0) {
      state.prosecution = {
        confirmed: caseEntry.decision !== 'not-reproduced',
        beforeMs: caseEntry.beforeMs,
        attack: '',
        attackLength: caseEntry.attackLength,
        growth: caseEntry.growth,
        reachability: caseEntry.reachability,
      } as any;
    }
    if (caseEntry.tirionAttempts > 0 && caseEntry.after === caseEntry.before && caseEntry.decision === 'failed') {
      state.fix = {
        ok: false,
        newSource: undefined,
        newFlags: undefined,
        sessionId: caseEntry.tirionSessionId,
        outcome: 'failed',
        exitCode: 1,
        attempts: caseEntry.tirionAttempts,
        changedFiles: [],
        error: caseEntry.reasons[0] ?? 'Tirion did not produce a fix',
      } as any;
    }
    if (caseEntry.afterMs > 0 || caseEntry.tests !== 'skipped' || caseEntry.equivalence.verdict !== 'unprovable') {
      state.witness = {
        safe: true,
        attackFixed: caseEntry.afterMs > 0 || caseEntry.decision === 'merged' || caseEntry.decision === 'needs-human',
        afterMs: caseEntry.afterMs,
        equivalence: caseEntry.equivalence,
        testsPass: caseEntry.tests === 'skipped' ? null : caseEntry.tests === 'pass',
        newSource: caseEntry.after,
      } as any;
    }

    const target = config.targets.find((t) => t.repo === c.repo) ?? config.targets[0];
    const targetGit = await getTargetGit(target);
    const worktreeDir = computeWorktreeDir(config, target, c.id);
    let worktreePrepared = fs.existsSync(worktreeDir);

    try {
      await runCaseSteps(nightDir, c.id, [
        {
          stepId: 'prosecute',
          handler: async () => {
            const prosecutionResult = await prosecuteFn(c, { timeoutMs: config.attackTimeoutMs, slowMs: config.slowMs });
            state.prosecution = prosecutionResult;
            fs.writeFileSync(path.join(caseDirAbs, 'attack.json'), JSON.stringify({
              attack: prosecutionResult.attack, attackLength: prosecutionResult.attackLength, beforeMs: prosecutionResult.beforeMs,
            }, null, 2));
            fs.writeFileSync(path.join(caseDirAbs, 'timings.json'), JSON.stringify({ beforeMs: prosecutionResult.beforeMs, growth: prosecutionResult.growth }, null, 2));
            caseEntry.attackLength = prosecutionResult.attackLength;
            caseEntry.beforeMs = prosecutionResult.beforeMs === 'timeout' ? config.attackTimeoutMs : prosecutionResult.beforeMs;
            caseEntry.growth = prosecutionResult.growth.map((g) => ({ len: g.len, ms: g.ms === 'timeout' ? config.attackTimeoutMs : g.ms }));
            caseEntry.reachability = prosecutionResult.reachability;
            if (!prosecutionResult.confirmed) {
              caseEntry.decision = 'not-reproduced';
              caseEntry.reasons = ['attack not reproduced'];
              caseEntry.decidedAt = nowFn().toISOString();
              writeDecided(caseEntry);
            }
            upsertCase(report, caseEntry); recomputeCounts(report); saveReport(nightDir, report);
            return { result: prosecutionResult };
          },
        },
        {
          stepId: 'fix',
          handler: async () => {
            if (state.prosecution && !state.prosecution.confirmed) return { result: { skipped: true, reason: 'not-reproduced' } };
            if (isSimulateMode()) {
              const fixResult = { ok: true, newSource: '(a)+$', newFlags: '', sessionId: 'sim-session', outcome: 'fixed', exitCode: 0, attempts: 1, changedFiles: [c.file] };
              state.fix = fixResult as any;
              fs.writeFileSync(path.join(caseDirAbs, 'tirion-result.json'), JSON.stringify(fixResult, null, 2));
              caseEntry.tirionSessionId = fixResult.sessionId;
              caseEntry.tirionAttempts = fixResult.attempts;
              caseEntry.after = fixResult.newSource;
              upsertCase(report, caseEntry); recomputeCounts(report); saveReport(nightDir, report);
              return { result: fixResult };
            }
            const wt = ensureCaseWorktree(targetGit, config, target, c.id, nightDir);
            worktreePrepared = true;
            let fixResult = await withNetworkRetry(() => fixFn({
              caseRecord: c,
              worktree: wt,
              attackPreview: (state.prosecution?.attack ?? '').slice(0, 120),
              attackLength: state.prosecution?.attackLength ?? 0,
              growth: state.prosecution?.growth ?? [],
              memoryHints: [],
              sonarRule: c.sonarRule ?? 'S5852/S8786',
              sonarIssueKey: c.sonarIssueKey ?? '',
              rotation,
              onModelSwitch,
            }), retryOpts());
            let totalFixAttempts = fixResult.attempts;
            // Track fix cost after initial fix step
            addFixCost(fixResult, caseEntry);
            if (fixResult.model) {
              caseEntry.models = caseEntry.models ?? [];
              if (!caseEntry.models.includes(fixResult.model)) caseEntry.models.push(fixResult.model);
            }
            // Per-case budget cap: stop this case if it overspent.
            if (caseBudgetExceeded(caseEntry)) {
              markCaseBudget(caseEntry);
              (state as any).budgetExceeded = true;
              await saveAndRender();
              return { result: { ...fixResult, budgetExceeded: true } };
            }
            // Single quota retry: if the fixer reported a quota outcome and we have a rotation,
            // the rotation has already switched models; retry once with the new model.
            if (!fixResult.ok && rotation && classifyOutcome({ ok: false, outcome: fixResult.outcome ?? '', error: fixResult.error }) === 'quota') {
              writeNightLog(nightDir, `QUOTA_RETRY case=${c.id} model=${rotation.label(rotation.current())}`);
              fixResult = await withNetworkRetry(() => fixFn({
                caseRecord: c,
                worktree: wt,
                attackPreview: (state.prosecution?.attack ?? '').slice(0, 120),
                attackLength: state.prosecution?.attackLength ?? 0,
                growth: state.prosecution?.growth ?? [],
                memoryHints: [],
                sonarRule: c.sonarRule ?? 'S5852/S8786',
                sonarIssueKey: c.sonarIssueKey ?? '',
                rotation,
                onModelSwitch,
              }), retryOpts());
              totalFixAttempts += fixResult.attempts;
              // Track quota retry cost
              addFixCost(fixResult, caseEntry);
              if (fixResult.model) {
                caseEntry.models = caseEntry.models ?? [];
                if (!caseEntry.models.includes(fixResult.model)) caseEntry.models.push(fixResult.model);
              }
              if (caseBudgetExceeded(caseEntry)) {
                markCaseBudget(caseEntry);
                (state as any).budgetExceeded = true;
                await saveAndRender();
                return { result: { ...fixResult, budgetExceeded: true } };
              }
            }
            state.fix = fixResult;
            copyTirionArtifacts(wt, c.id, caseDirAbs);
            caseEntry.tirionSessionId = fixResult.sessionId ?? '';
            caseEntry.tirionAttempts = totalFixAttempts;
            if (fixResult.ok && fixResult.newSource) caseEntry.after = fixResult.newSource;
            if (!fixResult.ok) {
              // Do not run Witness on an unchanged/half-edited worktree. Reset the
              // flagged file so no stray edit is left behind, then fail with the
              // real Tirion reason.
              try {
                targetGit.forCwd(wt).runGit(['checkout', '--', c.file]);
              } catch {
                // best effort: the worktree is throwaway and will be removed later
              }
              const reason = describeFixFailure(fixResult);
              caseEntry.decision = 'failed';
              caseEntry.reasons = [reason];
              caseEntry.tests = 'skipped';
              caseEntry.gate = 'NONE';
              caseEntry.decidedAt = nowFn().toISOString();
              upsertCase(report, caseEntry); recomputeCounts(report); saveReport(nightDir, report);
              writeDecided(caseEntry);
              writeNightLog(nightDir, `FIX_FAILED case=${c.id} attempts=${fixResult.attempts} reason=${reason}`);
              addEvent(report, { at: new Date().toISOString(), kind: 'failure', caseId: c.id, text: reason });
              await saveAndRender();
              return { result: { ...fixResult, error: reason }, terminal: { kind: 'failed', reason } };
            }
            if (fixResult.outcome === 'timeout-with-edit') {
              writeNightLog(nightDir, `FIX_TIMEOUT_EDIT case=${c.id} note=Tirion ran out of time after editing the regex; the Witness judges the edit`);
            }
            upsertCase(report, caseEntry); recomputeCounts(report); saveReport(nightDir, report);
            return { result: fixResult };
          },
        },
        {
          stepId: 'witness',
          handler: async () => {
            if ((state as any).budgetExceeded) return { result: { skipped: true, reason: 'case-budget' } };
            if (state.prosecution && !state.prosecution.confirmed) return { result: { skipped: true, reason: 'not-reproduced' } };
            if (state.fix && !state.fix.ok) return { result: { skipped: true, reason: 'fix-not-ok' } };
            writeNightLog(nightDir, `WITNESS_START case=${c.id}`);
            await maybeSleepForDrill('witness', sleepFn);
            if (isSimulateMode()) {
              const witnessResult = {
                safe: true, attackFixed: true, afterMs: 0.2 as number | 'timeout',
                equivalence: { verdict: 'equivalent' as const, examples: [] as string[], reason: '' },
                testsPass: true as boolean | null,
                newSource: state.fix?.newSource ?? c.pattern,
              };
              state.witness = { ...witnessResult } as any;
              fs.writeFileSync(path.join(caseDirAbs, 'witness.json'), JSON.stringify(witnessResult, null, 2));
              caseEntry.afterMs = 0.2;
              caseEntry.equivalence = witnessResult.equivalence;
              caseEntry.tests = 'pass';
              upsertCase(report, caseEntry); recomputeCounts(report); saveReport(nightDir, report);
              return { result: witnessResult };
            }
            if (!worktreePrepared) {
              ensureCaseWorktree(targetGit, config, target, c.id, nightDir);
              worktreePrepared = true;
            }
            const wt = computeWorktreeDir(config, target, c.id);
            const newSource = state.fix?.newSource ?? c.pattern;
            const newFlags = state.fix?.newFlags ?? c.flags;
            const witnessResult = await witnessFn(c, newSource, newFlags, state.prosecution!, { worktree: wt, testCmd: target?.testCmd });
            const rounds = maxRefixRounds(config.refixRounds);
            let current = witnessResult;
            let round = 0;
            while (round < rounds && !dryRun && !shouldStop()) {
              const reason = refixReason(current);
              if (!reason) break;
              round += 1;
              writeNightLog(nightDir, `REFIX case=${c.id} round=${round} reason=${reason}`);
              writeEventJsonl(nightDir, { event: 'REFIX', caseId: c.id, round, reason });
              fs.writeFileSync(path.join(caseDirAbs, `witness-round-${round - 1}.json`), JSON.stringify(current, null, 2) + '\n');
              try {
                targetGit.forCwd(wt).runGit(['checkout', '--', c.file]);
              } catch {
                // best effort: the worktree is throwaway and will be removed later
              }
              const retryFacts = buildRetryFacts({ reason, oldSource: c.pattern, newSource: (current as any).newSource ?? newSource, flags: newFlags, afterMs: current.afterMs, attack: state.prosecution?.attack ?? '', attackLength: state.prosecution?.attackLength ?? 0, examples: (current.equivalence as { examples: string[] }).examples, testsOutputTail: (current as any).testsOutputTail });
              const refix = await withNetworkRetry(() => fixFn({
                caseRecord: c,
                worktree: wt,
                attackPreview: (state.prosecution?.attack ?? '').slice(0, 120),
                attackLength: state.prosecution?.attackLength ?? 0,
                growth: state.prosecution?.growth ?? [],
                memoryHints: [],
                retryFacts,
                sonarRule: c.sonarRule ?? 'S5852/S8786',
                sonarIssueKey: c.sonarIssueKey ?? '',
                rotation,
                onModelSwitch,
              }), retryOpts());
              copyTirionArtifacts(wt, c.id, caseDirAbs);
              caseEntry.tirionAttempts = (caseEntry.tirionAttempts ?? 0) + (refix.attempts ?? 1);
              addFixCost(refix, caseEntry);
              if (refix.model) {
                caseEntry.models = caseEntry.models ?? [];
                if (!caseEntry.models.includes(refix.model)) caseEntry.models.push(refix.model);
              }
              if (caseBudgetExceeded(caseEntry)) {
                markCaseBudget(caseEntry);
                await saveAndRender();
                state.witness = current;
                return { result: { ...refix, budgetExceeded: true }, terminal: { kind: 'failed', reason: caseEntry.reasons[0] } };
              }
              if (!refix.ok || !refix.newSource) break;
              state.fix = refix;
              caseEntry.after = refix.newSource;
              current = await witnessFn(c, refix.newSource, refix.newFlags ?? newFlags, state.prosecution!, { worktree: wt, testCmd: target?.testCmd });
            }
            caseEntry.refixRounds = round;
            state.witness = current;
            fs.mkdirSync(caseDirAbs, { recursive: true });
            fs.writeFileSync(path.join(caseDirAbs, 'witness.json'), JSON.stringify(current, null, 2) + '\n');
            caseEntry.afterMs = current.afterMs === 'timeout' ? config.attackTimeoutMs : current.afterMs;
            caseEntry.equivalence = current.equivalence;
            caseEntry.tests = current.testsPass === null ? 'skipped' : current.testsPass ? 'pass' : 'fail';
            upsertCase(report, caseEntry); recomputeCounts(report); saveReport(nightDir, report);
            return { result: current };
          },
        },
        {
          stepId: 'pr',
          handler: async () => {
            if ((state as any).budgetExceeded) return { result: { skipped: true, reason: 'case-budget' } };
            if (dryRun) return { result: { skipped: true, reason: 'dry-run' } };
            if (isSimulateMode()) return { result: { skipped: true, reason: 'simulate' } };
            if (state.prosecution && !state.prosecution.confirmed) return { result: { skipped: true, reason: 'not-reproduced' } };
            if (!state.fix?.ok) return { result: { skipped: true, reason: 'fix-not-ok' } };
            if (!state.witness?.safe || !state.witness?.attackFixed) {
              return { result: { skipped: true, reason: 'witness-not-passed' } };
            }
            const branch = `backtrack/${c.id}`;
            const wt = ensureCaseWorktree(targetGit, config, target, c.id, nightDir);
            worktreePrepared = true;
            const worktreeGit = targetGit.forCwd(wt);
            const changed = Array.isArray(state.fix.changedFiles) && state.fix.changedFiles.length > 0
              ? state.fix.changedFiles
              : [c.file];
            try {
              worktreeGit.commit(changed, `Fix ReDoS in ${c.file}:${c.line} (Backtrack case ${c.id})`);
            } catch (err) {
              if (err instanceof HookBlockedError) {
                const firstLine = (err.outputTail.split(/\r?\n/).find((l) => l.trim().length > 0) ?? err.message).trim().slice(0, 160);
                const hookReason = `the target's ${err.hookName} hook blocked the commit: ${firstLine}`;
                caseEntry.decision = 'needs-human';
                caseEntry.reasons = [hookReason, ...(caseEntry.reasons ?? [])];
                caseEntry.decidedAt = nowFn().toISOString();
                upsertCase(report, caseEntry); recomputeCounts(report); saveReport(nightDir, report);
                writeNightLog(nightDir, `HOOK_BLOCKED case=${c.id} hook=${err.hookName}`);
                writeDecided(caseEntry);
                (state as any).hookBlocked = true;
                return { result: { skipped: true, reason: 'hook-blocked', hook: err.hookName } };
              }
              throw err;
            }
            await withNetworkRetry(() => { worktreeGit.push(branch, 'origin'); }, retryOpts());
            const pr = await withNetworkRetry(() => targetGit.openPr(
              branch,
              `fix(regex): harden ${c.file}:${c.line} against ReDoS`,
              prBody(c, state.prosecution, state.witness, state.gate ?? 'NONE', state.fix?.sessionId),
              target?.branch ?? 'main',
              `${c.id}:pr`,
            ), retryOpts());
            state.pr = { number: pr.number, url: pr.url };
            caseEntry.pr = state.pr;
            fs.writeFileSync(path.join(caseDirAbs, 'pr.json'), JSON.stringify(state.pr, null, 2));
            upsertCase(report, caseEntry); saveReport(nightDir, report);
            writeNightLog(nightDir, `PR_READY case=${c.id} pr=${state.pr.number} url=${state.pr.url}`);
            return { result: state.pr };
          },
        },
        {
          stepId: 'gate',
          handler: async () => {
            if ((state as any).budgetExceeded) return { result: { skipped: true, reason: 'case-budget' } };
            if ((state as any).hookBlocked) return { result: { skipped: true, reason: 'hook-blocked' } };
            if (state.fix && !state.fix.ok) return { result: { skipped: true, reason: 'fix-not-ok' } };
            if (dryRun || isSimulateMode()) {
              state.gate = 'NONE';
              caseEntry.gate = 'NONE';
              upsertCase(report, caseEntry); saveReport(nightDir, report);
              return { result: { status: 'NONE', skipped: true, reason: dryRun ? 'dry-run' : 'simulate' } };
            }
            if (!state.pr) {
              state.gate = 'NONE'; caseEntry.gate = 'NONE';
              return { result: { status: 'NONE', skipped: true, reason: 'no-pr' } };
            }
            const status = await withNetworkRetry(() => sonar.waitForAnalysis(target?.sonarProjectKey ?? c.repo, String(state.pr!.number)), retryOpts());
            state.gate = status; caseEntry.gate = status;
            upsertCase(report, caseEntry); saveReport(nightDir, report);
            return { result: { status } };
          },
        },
        {
          stepId: 'decide',
          handler: async () => {
            if ((state as any).budgetExceeded) {
              // decision already recorded by budget enforcement
              return { result: { decision: caseEntry.decision, reasons: caseEntry.reasons } };
            }
            if ((state as any).hookBlocked) {
              // decision already recorded by the pr step when a repo hook blocked the commit
              return { result: { decision: caseEntry.decision, reasons: caseEntry.reasons } };
            }
            if (state.fix && !state.fix.ok) {
              const decisionResult = { decision: 'failed' as const, reasons: caseEntry.reasons.length > 0 ? caseEntry.reasons : ['Tirion did not produce a fix'] };
              caseEntry.decision = 'failed';
              caseEntry.reasons = decisionResult.reasons;
              caseEntry.decidedAt = nowFn().toISOString();
              upsertCase(report, caseEntry); recomputeCounts(report); saveReport(nightDir, report);
              writeDecided(caseEntry);
              return { result: decisionResult, terminal: { kind: 'failed', reason: decisionResult.reasons[0] } };
            }
            if (state.prosecution && !state.prosecution.confirmed) {
              const decisionResult = { decision: 'not-reproduced' as const, reasons: ['attack not reproduced'] };
              caseEntry.decision = 'not-reproduced';
              caseEntry.reasons = decisionResult.reasons;
              caseEntry.decidedAt = nowFn().toISOString();
              upsertCase(report, caseEntry); recomputeCounts(report); saveReport(nightDir, report);
              writeDecided(caseEntry);
              return { result: decisionResult };
            }
            const decisionResult = decide({
              attackFixed: state.witness?.attackFixed ?? false,
              equivalence: state.witness?.equivalence?.verdict ?? 'unprovable',
              testsPass: state.witness?.testsPass ?? null,
              gate: state.gate ?? 'NONE',
            });
            state.decision = decisionResult;
            caseEntry.decision = decisionResult.decision;
            caseEntry.reasons = decisionResult.reasons;
            caseEntry.decidedAt = nowFn().toISOString();
            upsertCase(report, caseEntry); recomputeCounts(report); saveReport(nightDir, report);
            writeDecided(caseEntry);

            if (!dryRun && state.pr) {
              if (decisionResult.decision === 'merged') {
                await withNetworkRetry(() => { targetGit.merge(state.pr!.number, 'squash'); }, retryOpts());
                writeNightLog(nightDir, `MERGED case=${c.id} pr=${state.pr.number}`);
                addEvent(report, { at: new Date().toISOString(), kind: 'note', caseId: c.id, text: `Merged PR #${state.pr.number}` });
              } else {
                await withNetworkRetry(() => { targetGit.label(state.pr!.number, 'needs-human'); }, retryOpts());
                await withNetworkRetry(() => { targetGit.comment(state.pr!.number, `Backtrack parked this case: ${decisionResult.reasons.join('; ')}`, `parked:${c.id}`); }, retryOpts());
                writeNightLog(nightDir, `PARKED case=${c.id} pr=${state.pr.number} reasons=${decisionResult.reasons.join('|')}`);
                addEvent(report, { at: new Date().toISOString(), kind: 'note', caseId: c.id, text: `Parked PR #${state.pr.number}: ${decisionResult.reasons.join('; ')}` });
              }
            } else if (dryRun) {
              writeNightLog(nightDir, `DRY_RUN case=${c.id} decision=${decisionResult.decision}`);
            }
            return { result: decisionResult };
          },
        },
      ]);
      return 'done';
    } catch (err) {
      if (err instanceof NetworkRetryDeadlineError) {
        const msg = safeError(err.causeError ?? err);
        writeNightLog(nightDir, `NETWORK_DEADLINE case=${c.id} error=${msg}`);
        addEvent(report, { at: new Date().toISOString(), kind: 'note', caseId: c.id, text: `Stopped waiting for network (deadline): ${msg}` });
        await saveAndRender();
        return 'stopped';
      }
      const msg = safeError(err);
      if (isTransientCaseFailure(err)) {
        const attempts = (transientAttempts.get(c.id) ?? 0) + 1;
        transientAttempts.set(c.id, attempts);
        if (attempts <= maxTransientRetries) {
          caseEntry.decision = 'needs-human';
          caseEntry.reasons = [`transient error (will retry ${attempts}/${maxTransientRetries}): ${msg}`];
          upsertCase(report, caseEntry); recomputeCounts(report);
          addEvent(report, { at: new Date().toISOString(), kind: 'retry', caseId: c.id, text: msg });
          saveReport(nightDir, report);
          await writeReportFn(nightDir).catch(() => undefined);
          writeNightLog(nightDir, `CASE_TRANSIENT case=${c.id} attempt=${attempts} error=${msg}`);
          return 'transient';
        }
      }
      caseEntry.decision = 'failed';
      caseEntry.reasons = [msg];
      caseEntry.decidedAt = nowFn().toISOString();
      upsertCase(report, caseEntry); recomputeCounts(report);
      writeDecided(caseEntry);
      addEvent(report, { at: new Date().toISOString(), kind: 'failure', caseId: c.id, text: msg });
      report.status = 'error';
      report.error = { agent: 'runner', message: msg, resumeCommand: `backtrack run --until 07:00` };
      saveReport(nightDir, report);
      await writeReportFn(nightDir).catch(() => undefined);
      writeNightLog(nightDir, `CASE_FAILED case=${c.id} error=${msg}`);
      // continue with next case
      return 'done';
    } finally {
      if (worktreePrepared && !isSimulateMode()) {
        const wt = computeWorktreeDir(config, target, c.id);
        cleanupWorktree(targetGit, wt);
        writeNightLog(nightDir, `WORKTREE_REMOVED case=${c.id} path=${wt}`);
      }
    }
  };

  const scoutAllTargets = async (): Promise<Case[]> => {
    if (isSimulateMode()) {
      return [{
        id: 'drillcase0001',
        repo: config.targets[0]?.repo ?? 'local/drill',
        file: 'src/target.ts',
        line: 1,
        pattern: '(a+)+$',
        flags: '',
        sonarIssueKey: 'DRILL:S5852',
        source: 'scan',
      }];
    }
    const found: Case[] = [];
    for (const target of config.targets) {
      if (shouldStop()) break;
      try {
        const cases = await withNetworkRetry(() => scoutFn(sonar, {
          repo: target.repo,
          sonarProjectKey: target.sonarProjectKey,
          localPath: resolveTargetLocalPath(target),
        }), retryOpts());
        found.push(...cases);
      } catch (err) {
        if (err instanceof NetworkRetryDeadlineError) throw err;
        const msg = safeError(err);
        writeNightLog(nightDir, `SCOUT_WARN target=${target.repo} error=${msg}`);
        addEvent(report, { at: new Date().toISOString(), kind: 'note', caseId: '', text: `Scout failed for ${target.repo}: ${msg}` });
        saveReport(nightDir, report);
      }
    }
    const seen = new Set<string>();
    return found.filter((c) => { if (seen.has(c.id)) return false; seen.add(c.id); return true; });
  };

  const recheckOpenPrGates = async (): Promise<number> => {
    for (const entry of report.cases) {
      if (!entry.pr) continue;
      if (entry.decision !== 'needs-human') continue;
      if (dryRun || isSimulateMode()) continue;
      const c = allKnownCases.get(entry.id);
      const target = config.targets.find((t) => t.repo === (c?.repo ?? entry.repo)) ?? config.targets[0];
      if (shouldStop()) break;
      try {
        const status = await withNetworkRetry(() => sonar.gate(target.sonarProjectKey, { pullRequest: String(entry.pr!.number) }), retryOpts());
        entry.gate = status;
        const decisionResult = decide({
          attackFixed: (entry.afterMs > 0 && entry.afterMs < config.attackTimeoutMs) || entry.after !== entry.before,
          equivalence: entry.equivalence.verdict,
          testsPass: entry.tests === 'skipped' ? null : entry.tests === 'pass',
          gate: status,
        });
        if (decisionResult.decision === 'merged') {
          const targetGit = await getTargetGit(target);
          await withNetworkRetry(() => { targetGit.merge(entry.pr!.number, 'squash'); }, retryOpts());
          entry.decision = 'merged';
          entry.reasons = [];
          writeNightLog(nightDir, `MERGED case=${entry.id} pr=${entry.pr.number}`);
          addEvent(report, { at: new Date().toISOString(), kind: 'note', caseId: entry.id, text: `Merged PR #${entry.pr.number} on recheck` });
        } else if (status !== 'NONE') {
          entry.reasons = decisionResult.reasons;
        }
        upsertCase(report, entry);
      } catch (err) {
        if (err instanceof NetworkRetryDeadlineError) throw err;
        const msg = safeError(err);
        writeNightLog(nightDir, `GATE_RECHECK_WARN case=${entry.id} error=${msg}`);
        addEvent(report, { at: new Date().toISOString(), kind: 'note', caseId: entry.id, text: `Gate recheck failed: ${msg}` });
      }
    }
    const openPrs = report.cases.filter((e) => e.pr && e.decision === 'needs-human').length;
    recomputeCounts(report);
    return openPrs;
  };

  try {
    const firstPass = async (): Promise<'ok' | 'stopped'> => {
      let allCases: Case[] = [];
      try {
        allCases = await scoutAllTargets();
      } catch (err) {
        if (err instanceof NetworkRetryDeadlineError) {
          const msg = safeError(err.causeError ?? err);
          writeNightLog(nightDir, `NETWORK_DEADLINE phase=scout error=`);
          addEvent(report, { at: new Date().toISOString(), kind: 'note', caseId: '', text: `Stopped waiting for network (deadline): ` });
          await saveAndRender();
          return 'stopped';
        }
        throw err;
      }
      for (const c of allCases) { allKnownCases.set(c.id, c); }
      report.counts.found = allKnownCases.size;
      await saveAndRender();

      for (const c of allCases) {
        if (opts.maxCases !== undefined && processed >= opts.maxCases) break;
        if (shouldStop()) { markDeadlineStop(); return 'stopped'; }
        if (nightBudgetExceeded()) { markBudgetStop(); return 'stopped'; }
        processed++;
        const result = await runOneCase(c);
        if (result === 'stopped') return 'stopped';
        if (result === 'done') doneCases.add(c.id);
        await saveAndRender();
        if (nightBudgetExceeded()) { markBudgetStop(); return 'stopped'; }
      }
      return 'ok';
    };

    const first = await firstPass();
    if (first === 'stopped') {
      // will finalize below
    } else if (deadline) {
      const intervalMs = Math.max(1, (config.watchIntervalMinutes ?? 15)) * 60_000;
      while (!shouldStop()) {
        const remaining = deadline.getTime() - nowFn().getTime();
        if (remaining <= 0) break;
        const waitMs = Math.min(intervalMs, remaining);
        await sleepFn(waitMs);
        if (shouldStop()) break;
        tickNumber++;
        let newCasesCount = 0;
        let retried = 0;
        try {
          const rescouted = await scoutAllTargets();
          for (const c of rescouted) {
            if (!allKnownCases.has(c.id)) {
              allKnownCases.set(c.id, c);
              newCasesCount++;
            }
          }
          const openPrs = await recheckOpenPrGates();
          if (nightBudgetExceeded()) {
            markBudgetStop();
            recomputeCounts(report);
            addEvent(report, { at: new Date().toISOString(), kind: 'note', caseId: '', text: `Night budget reached: spent $${report.costUsd.toFixed(2)} of $${(config.maxUsdPerNight ?? 0).toFixed(2)}` });
            await saveAndRender();
            break;
          }

          for (const [id, c] of allKnownCases.entries()) {
            if (shouldStop()) break;
            if (nightBudgetExceeded()) { markBudgetStop(); break; }
            const entry = report.cases.find((x) => x.id === id);
            const isDone = doneCases.has(id) || (entry && (entry.decision === 'merged' || entry.decision === 'not-reproduced'));
            if (isDone) continue;
            const attempts = transientAttempts.get(id) ?? 0;
            if (entry && entry.decision === 'failed') continue;
            const isNew = !entry;
            const isTransientRetry = attempts > 0 && attempts <= maxTransientRetries && entry?.decision !== 'merged' && entry?.decision !== 'not-reproduced';
            if (!isNew && !isTransientRetry) continue;
            if (isTransientRetry) retried++;
            if (opts.maxCases !== undefined && processed >= opts.maxCases) continue;
            processed++;
            const result = await runOneCase(c);
            if (result === 'stopped') break;
            if (result === 'done') doneCases.add(id);
            if (nightBudgetExceeded()) { markBudgetStop(); break; }
          }

          const openPrsAfter = report.cases.filter((e) => e.pr && e.decision === 'needs-human').length;
          report.counts.found = allKnownCases.size;
          recomputeCounts(report);
          const watchMsg = `WATCH_TICK n=${tickNumber} open_prs=${openPrsAfter} retried=${retried} new_cases=${newCasesCount}`;
          writeNightLog(nightDir, watchMsg);
          addEvent(report, { at: new Date().toISOString(), kind: 'note', caseId: '', text: watchMsg });
          await saveAndRender();
        } catch (err) {
          if (err instanceof NetworkRetryDeadlineError) {
            const msg = safeError(err.causeError ?? err);
            writeNightLog(nightDir, `NETWORK_DEADLINE tick=${tickNumber} error=${msg}`);
            addEvent(report, { at: new Date().toISOString(), kind: 'note', caseId: '', text: `Stopped waiting for network (deadline): ${msg}` });
            await saveAndRender();
            break;
          }
          const msg = safeError(err);
          writeNightLog(nightDir, `WATCH_TICK_ERROR n=${tickNumber} error=${msg}`);
          addEvent(report, { at: new Date().toISOString(), kind: 'failure', caseId: '', text: `Watch tick ${tickNumber} error: ${msg}` });
          await saveAndRender();
        }
      }
    }

    const hasFailures = report.cases.some((c) => c.decision === 'failed');
    if (hasFailures) {
      report.status = 'error';
      if (!report.error) {
        const failed = report.cases.find((c) => c.decision === 'failed');
        report.error = { agent: 'runner', message: failed?.reasons?.[0] ?? 'case failed', resumeCommand: 'backtrack run --until 07:00' };
      }
    } else {
      report.status = allKnownCases.size === 0 ? 'empty' : 'success';
    }
    report.endedAt = new Date().toISOString();
    report.shiftHours = msToHours(report.startedAt, report.endedAt);
    saveReport(nightDir, report);
    await writeMorningReport(nightDir);
    writeNightLog(nightDir, `NIGHT_END night=${night} status=${report.status} merged=${report.counts.merged}`);
    try { fs.unlinkSync(pidPath); } catch { /* ignore */ }
  } catch (err) {
    const msg = safeError(err);
    report.status = 'error';
    report.error = { agent: 'runner', message: msg, resumeCommand: `backtrack run --until 07:00` };
    report.endedAt = new Date().toISOString();
    report.shiftHours = msToHours(report.startedAt, report.endedAt);
    addEvent(report, { at: new Date().toISOString(), kind: 'failure', caseId: '', text: msg });
    saveReport(nightDir, report);
    await writeMorningReport(nightDir).catch(() => undefined);
    writeNightLog(nightDir, `NIGHT_ERROR error=${msg}`);
    throw err;
  }
}




