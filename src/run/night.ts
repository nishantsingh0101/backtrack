import fs from 'node:fs';
import path from 'node:path';
import { runCaseSteps } from './journal.js';
import { writeNightLog, writeEventJsonl } from './log.js';
import { writeMorningReport } from '../report/site.js';
import { decide } from '../gate/decide.js';
import { scout, prosecute, witness } from '../agents/index.js';
import { fixWithTirion } from '../fixer/index.js';
import { GitClient } from '../git/client.js';
import { SonarClient } from '../sonar/client.js';
import type { Case } from '../cases/model.js';
import type { NightReport, ReportCase, ReportEvent, ReportCounts } from '../report/types.js';

type TargetConfig = { repo: string; branch?: string; sonarProjectKey: string; testCmd?: string; localPath?: string };

type Config = {
  targets: TargetConfig[];
  attackTimeoutMs: number;
  slowMs: number;
  fixedMs: number;
  fuzzCount: number;
  worktreesRoot?: string;
};

export function loadConfig(configPath: string): Config {
  const raw = JSON.parse(fs.readFileSync(configPath, 'utf8')) as Partial<Config>;
  return {
    targets: raw.targets ?? [],
    attackTimeoutMs: raw.attackTimeoutMs ?? 2000,
    slowMs: raw.slowMs ?? 100,
    fixedMs: raw.fixedMs ?? 10,
    fuzzCount: raw.fuzzCount ?? 20000,
    worktreesRoot: typeof raw.worktreesRoot === 'string' && raw.worktreesRoot.trim() ? raw.worktreesRoot : undefined,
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
    return JSON.parse(fs.readFileSync(reportPath, 'utf8')) as NightReport;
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

function recomputeCounts(report: NightReport): void {
  const counts = emptyCounts();
  counts.found = report.cases.length;
  for (const c of report.cases) {
    if (c.decision === 'merged') counts.merged++;
    if (c.decision === 'needs-human') counts.needsYou++;
    if (c.decision === 'failed') counts.failed++;
    if (c.decision === 'not-reproduced') counts.notReproduced++;
    if (c.beforeMs > 0 || c.attackLength > 0) counts.confirmed++;
  }
  report.counts = counts;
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

function ensureTargetRepoReady(target: TargetConfig, nightDir: string): GitClient {
  const localPath = resolveTargetLocalPath(target);
  const git = new GitClient({ cwd: localPath });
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

export function ensureWorktreeDependencies(targetLocalPath: string, worktreeDir: string, nightDir: string, caseId: string): void {
  const targetNodeModules = path.join(targetLocalPath, 'node_modules');
  const worktreeNodeModules = path.join(worktreeDir, 'node_modules');
  if (!fs.existsSync(targetNodeModules)) return;
  if (fs.existsSync(worktreeNodeModules)) return;
  try {
    const stat = fs.lstatSync(targetNodeModules);
    // Use a junction for directories on Windows; also fine for dir symlinks elsewhere.
    const type = stat.isDirectory() ? 'junction' : 'file';
    fs.symlinkSync(targetNodeModules, worktreeNodeModules, type);
    writeNightLog(nightDir, `WORKTREE_DEPS case=${caseId} linked=node_modules`);
  } catch (err) {
    // Best-effort: tests may still pass without deps (e.g. no deps needed) or fail later with a clear error.
    const msg = err instanceof Error ? err.message : String(err);
    writeNightLog(nightDir, `WORKTREE_DEPS_WARN case=${caseId} error=${msg}`);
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

async function maybeSleepForDrill(stepId: string): Promise<void> {
  if (!isDrillMode()) return;
  if (stepId === 'witness') {
    // Signal that we are inside witness, then wait to be killed.
    writeNightLog(process.env.BACKTRACK_DRILL_NIGHT_DIR ?? process.cwd(), 'DRILL_IN_WITNESS');
    await new Promise((resolve) => setTimeout(resolve, 30_000));
  }
}

export async function runNight(opts: {
  configPath: string;
  until?: string;
  maxCases?: number;
  dryRun?: boolean;
}): Promise<void> {
  const config = loadConfig(opts.configPath);
  const dryRun = opts.dryRun ?? false;
  const startedAt = new Date().toISOString();
  const night = process.env.BACKTRACK_NIGHT ?? nightName(new Date(startedAt));
  const nightDir = path.resolve(process.cwd(), 'runs', night);
  fs.mkdirSync(nightDir, { recursive: true });
  if (isDrillMode()) process.env.BACKTRACK_DRILL_NIGHT_DIR = nightDir;

  const report = ensureReport(nightDir, night, config.targets, startedAt);
  report.status = 'in_progress';
  saveReport(nightDir, report);
  writeNightLog(nightDir, `NIGHT_START night=${night} dryRun=${dryRun}`);
  writeEventJsonl(nightDir, { event: 'NIGHT_START', night, dryRun });

  const deadline = untilDeadline(opts.until, new Date(startedAt));
  const sonar = new SonarClient({ token: process.env.SONAR_TOKEN });
  const targetGitClients = new Map<string, GitClient>();
  let processed = 0;

  const getTargetGit = (target: TargetConfig): GitClient => {
    const key = resolveTargetLocalPath(target);
    const existing = targetGitClients.get(key);
    if (existing) return existing;
    const created = isDrillMode()
      ? new GitClient({ cwd: process.cwd() })
      : ensureTargetRepoReady(target, nightDir);
    targetGitClients.set(key, created);
    return created;
  };

  try {
    let allCases: Case[] = [];
    if (isSimulateMode()) {
      // Deterministic fake case for unit tests only (never used by drill default).
      allCases = [{
        id: 'drillcase0001',
        repo: config.targets[0]?.repo ?? 'local/drill',
        file: 'src/target.ts',
        line: 1,
        pattern: '(a+)+$',
        flags: '',
        sonarIssueKey: 'DRILL:S5852',
        source: 'scan',
      }];
    } else {
      for (const target of config.targets) {
        try {
          const cases = await scout(sonar, {
            repo: target.repo,
            sonarProjectKey: target.sonarProjectKey,
            localPath: resolveTargetLocalPath(target),
          });
          allCases.push(...cases);
        } catch (err) {
          const msg = safeError(err);
          writeNightLog(nightDir, `SCOUT_WARN target=${target.repo} error=${msg}`);
          addEvent(report, { at: new Date().toISOString(), kind: 'note', caseId: '', text: `Scout failed for ${target.repo}: ${msg}` });
          saveReport(nightDir, report);
        }
      }
    }

    const seen = new Set<string>();
    allCases = allCases.filter((c) => {
      if (seen.has(c.id)) return false;
      seen.add(c.id);
      return true;
    });

    report.counts.found = allCases.length;
    saveReport(nightDir, report);

    for (const c of allCases) {
      if (opts.maxCases !== undefined && processed >= opts.maxCases) break;
      if (deadline && Date.now() >= deadline.getTime()) {
        writeNightLog(nightDir, `NIGHT_STOP reason=until deadline=${deadline.toISOString()}`);
        break;
      }

      const caseEvidenceDir = path.join('runs', night, 'cases', c.id);
      const caseDirAbs = path.join(nightDir, 'cases', c.id);
      fs.mkdirSync(caseDirAbs, { recursive: true });

      const caseEntry: ReportCase = {
        id: c.id,
        repo: c.repo,
        file: c.file,
        line: c.line,
        sonarRule: c.sonarRule ?? 'S5852/S8786',
        sonarIssueKey: c.sonarIssueKey ?? '',
        before: c.pattern,
        after: c.pattern,
        attackLength: 0,
        beforeMs: 0,
        afterMs: 0,
        growth: [],
        reachability: { label: 'unknown', reason: 'not analyzed' },
        equivalence: { verdict: 'unprovable', examples: [], reason: 'not analyzed' },
        tests: 'skipped',
        gate: 'NONE',
        decision: 'needs-human',
        reasons: [],
        tirionSessionId: '',
        tirionAttempts: 0,
        evidenceDir: caseEvidenceDir,
      };
      upsertCase(report, caseEntry);
      recomputeCounts(report);
      saveReport(nightDir, report);
      await writeMorningReport(nightDir).catch(() => undefined);

      const state: {
        prosecution?: Awaited<ReturnType<typeof prosecute>>;
        fix?: Awaited<ReturnType<typeof fixWithTirion>>;
        witness?: Awaited<ReturnType<typeof witness>>;
        pr?: { number: number; url: string };
        gate?: 'OK' | 'ERROR' | 'NONE';
        decision?: ReturnType<typeof decide>;
      } = {};

      const target = config.targets.find((t) => t.repo === c.repo) ?? config.targets[0];
      const targetGit = getTargetGit(target);
      const worktreeDir = isDrillMode()
        ? path.resolve(process.cwd(), '..', `worktree-${c.id}`)
        : computeWorktreeDir(config, target, c.id);
      let worktreePrepared = false;

      try {
        await runCaseSteps(nightDir, c.id, [
          {
            stepId: 'prosecute',
            handler: async () => {
              if (isDrillMode()) {
                const prosecutionResult = {
                  confirmed: true,
                  beforeMs: 2000 as number | 'timeout',
                  attack: 'a'.repeat(50) + '!',
                  attackLength: 51,
                  growth: [{ len: 10, ms: 1 as number | 'timeout' }, { len: 20, ms: 50 as number | 'timeout' }],
                  reachability: { label: 'internal' as const, reason: 'drill simulated case' },
                };
                state.prosecution = prosecutionResult;
                fs.writeFileSync(path.join(caseDirAbs, 'attack.json'), JSON.stringify(prosecutionResult, null, 2));
                fs.writeFileSync(path.join(caseDirAbs, 'timings.json'), JSON.stringify({ beforeMs: prosecutionResult.beforeMs, growth: prosecutionResult.growth }, null, 2));
                caseEntry.attackLength = prosecutionResult.attackLength;
                caseEntry.beforeMs = 2000;
                caseEntry.growth = [{ len: 10, ms: 1 }, { len: 20, ms: 50 }];
                caseEntry.reachability = prosecutionResult.reachability;
                upsertCase(report, caseEntry); recomputeCounts(report); saveReport(nightDir, report);
                return { result: prosecutionResult };
              }
              const prosecutionResult = await prosecute(c, { timeoutMs: config.attackTimeoutMs, slowMs: config.slowMs });
              state.prosecution = prosecutionResult;
              fs.writeFileSync(path.join(caseDirAbs, 'attack.json'), JSON.stringify({
                attack: prosecutionResult.attack, attackLength: prosecutionResult.attackLength, beforeMs: prosecutionResult.beforeMs,
              }, null, 2));
              fs.writeFileSync(path.join(caseDirAbs, 'timings.json'), JSON.stringify({ beforeMs: prosecutionResult.beforeMs, growth: prosecutionResult.growth }, null, 2));
              caseEntry.attackLength = prosecutionResult.attackLength;
              caseEntry.beforeMs = prosecutionResult.beforeMs === 'timeout' ? config.attackTimeoutMs : prosecutionResult.beforeMs;
              caseEntry.growth = prosecutionResult.growth.map((g) => ({ len: g.len, ms: g.ms === 'timeout' ? config.attackTimeoutMs : g.ms }));
              caseEntry.reachability = prosecutionResult.reachability;
              if (!prosecutionResult.confirmed) { caseEntry.decision = 'not-reproduced'; caseEntry.reasons = ['attack not reproduced']; }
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
                state.fix = fixResult;
                fs.writeFileSync(path.join(caseDirAbs, 'tirion-result.json'), JSON.stringify(fixResult, null, 2));
                caseEntry.tirionSessionId = fixResult.sessionId;
                caseEntry.tirionAttempts = fixResult.attempts;
                caseEntry.after = fixResult.newSource;
                upsertCase(report, caseEntry); recomputeCounts(report); saveReport(nightDir, report);
                return { result: fixResult };
              }
              const wt = ensureCaseWorktree(targetGit, config, target, c.id, nightDir);
              worktreePrepared = true;
              const fixResult = await fixWithTirion({
                caseRecord: c,
                worktree: wt,
                attackPreview: (state.prosecution?.attack ?? '').slice(0, 120),
                attackLength: state.prosecution?.attackLength ?? 0,
                growth: state.prosecution?.growth ?? [],
                memoryHints: [],
                sonarRule: c.sonarRule ?? 'S5852/S8786',
                sonarIssueKey: c.sonarIssueKey ?? '',
              });
              state.fix = fixResult;
              fs.writeFileSync(path.join(caseDirAbs, 'tirion-result.json'), JSON.stringify(fixResult, null, 2));
              caseEntry.tirionSessionId = fixResult.sessionId ?? '';
              caseEntry.tirionAttempts = fixResult.attempts;
              if (fixResult.ok && fixResult.newSource) caseEntry.after = fixResult.newSource;
              upsertCase(report, caseEntry); recomputeCounts(report); saveReport(nightDir, report);
              return { result: fixResult };
            },
          },
          {
            stepId: 'witness',
            handler: async () => {
              if (state.prosecution && !state.prosecution.confirmed) return { result: { skipped: true, reason: 'not-reproduced' } };
              writeNightLog(nightDir, `WITNESS_START case=${c.id}`);
              await maybeSleepForDrill('witness');
              if (isSimulateMode()) {
                const witnessResult = {
                  safe: true, attackFixed: true, afterMs: 0.2 as number | 'timeout',
                  equivalence: { verdict: 'equivalent' as const, examples: [] as string[], reason: '' },
                  testsPass: true as boolean | null,
                  newSource: state.fix?.newSource ?? c.pattern,
                };
                state.witness = { ...witnessResult };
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
              const witnessResult = await witness(c, newSource, newFlags, state.prosecution!, { worktree: wt, testCmd: target?.testCmd });
              state.witness = witnessResult;
              fs.writeFileSync(path.join(caseDirAbs, 'witness.json'), JSON.stringify(witnessResult, null, 2));
              caseEntry.afterMs = witnessResult.afterMs === 'timeout' ? config.attackTimeoutMs : witnessResult.afterMs;
              caseEntry.equivalence = witnessResult.equivalence;
              caseEntry.tests = witnessResult.testsPass === null ? 'skipped' : witnessResult.testsPass ? 'pass' : 'fail';
              upsertCase(report, caseEntry); recomputeCounts(report); saveReport(nightDir, report);
              return { result: witnessResult };
            },
          },
          {
            stepId: 'pr',
            handler: async () => {
              if (dryRun) return { result: { skipped: true, reason: 'dry-run' } };
              if (isSimulateMode()) return { result: { skipped: true, reason: 'simulate' } };
              if (state.prosecution && !state.prosecution.confirmed) return { result: { skipped: true, reason: 'not-reproduced' } };
              if (!state.fix?.ok) return { result: { skipped: true, reason: 'fix-not-ok' } };
              // Only open PR after witness passes (safety + attack fixed + tests pass decision happens later,
              // but the spec requires "after the witness step passes, commit... push... and open the PR").
              if (!state.witness?.safe || !state.witness?.attackFixed) {
                return { result: { skipped: true, reason: 'witness-not-passed' } };
              }
              const branch = `backtrack/${c.id}`;
              const wt = ensureCaseWorktree(targetGit, config, target, c.id, nightDir);
              worktreePrepared = true;
              const worktreeGit = targetGit.forCwd(wt);

              // Commit the change in the worktree (idempotent: if nothing to commit, commit() is a no-op).
              const changed = Array.isArray(state.fix.changedFiles) && state.fix.changedFiles.length > 0
                ? state.fix.changedFiles
                : [c.file];
              worktreeGit.commit(changed, `Fix ReDoS in ${c.file}:${c.line} (Backtrack case ${c.id})`);

              // Push branch to origin of that target.
              worktreeGit.push(branch, 'origin');

              // Open PR against target.branch with evidence and idempotency marker.
              const pr = targetGit.openPr(
                branch,
                `fix(regex): harden ${c.file}:${c.line} against ReDoS`,
                prBody(c, state.prosecution, state.witness, state.gate ?? 'NONE', state.fix?.sessionId),
                target?.branch ?? 'main',
                `${c.id}:pr`,
              );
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
              const status = await sonar.waitForAnalysis(target?.sonarProjectKey ?? c.repo, String(state.pr.number));
              state.gate = status; caseEntry.gate = status;
              upsertCase(report, caseEntry); saveReport(nightDir, report);
              return { result: { status } };
            },
          },
          {
            stepId: 'decide',
            handler: async () => {
              if (state.prosecution && !state.prosecution.confirmed) {
                const decisionResult = { decision: 'not-reproduced' as const, reasons: ['attack not reproduced'] };
                caseEntry.decision = 'not-reproduced';
                caseEntry.reasons = decisionResult.reasons;
                upsertCase(report, caseEntry); recomputeCounts(report); saveReport(nightDir, report);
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
              upsertCase(report, caseEntry); recomputeCounts(report); saveReport(nightDir, report);

              if (!dryRun && state.pr) {
                if (decisionResult.decision === 'merged') {
                  targetGit.merge(state.pr.number, 'squash');
                  writeNightLog(nightDir, `MERGED case=${c.id} pr=${state.pr.number}`);
                  addEvent(report, { at: new Date().toISOString(), kind: 'note', caseId: c.id, text: `Merged PR #${state.pr.number}` });
                } else {
                  targetGit.label(state.pr.number, 'needs-human');
                  targetGit.comment(state.pr.number, `Backtrack parked this case: ${decisionResult.reasons.join('; ')}`, `parked:${c.id}`);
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
      } catch (err) {
        const msg = safeError(err);
        caseEntry.decision = 'failed';
        caseEntry.reasons = [msg];
        upsertCase(report, caseEntry); recomputeCounts(report);
        addEvent(report, { at: new Date().toISOString(), kind: 'failure', caseId: c.id, text: msg });
        report.status = 'error';
        report.error = { agent: 'runner', message: msg, resumeCommand: `backtrack run --until 07:00` };
        saveReport(nightDir, report);
        await writeMorningReport(nightDir).catch(() => undefined);
        writeNightLog(nightDir, `CASE_FAILED case=${c.id} error=${msg}`);
        // continue with next case
      } finally {
        // After a case is finished (merged, parked or failed), remove the worktree but keep the branch.
        if (worktreePrepared && !isDrillMode() && !isSimulateMode()) {
          const wt = computeWorktreeDir(config, target, c.id);
          cleanupWorktree(targetGit, wt);
          writeNightLog(nightDir, `WORKTREE_REMOVED case=${c.id} path=${wt}`);
        }
      }

      processed++;
      saveReport(nightDir, report);
      await writeMorningReport(nightDir).catch(() => undefined);
    }

    if (report.status !== 'error') {
      report.status = allCases.length === 0 ? 'empty' : 'success';
    }
    report.endedAt = new Date().toISOString();
    report.shiftHours = msToHours(report.startedAt, report.endedAt);
    saveReport(nightDir, report);
    await writeMorningReport(nightDir);
    writeNightLog(nightDir, `NIGHT_END night=${night} status=${report.status} merged=${report.counts.merged}`);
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
