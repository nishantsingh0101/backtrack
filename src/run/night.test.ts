import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { loadConfig, ensureWorktreeDependencies, runNight, isTransientCaseFailure } from './night.js';
import { HookBlockedError } from '../git/client.js';

test('loadConfig applies defaults and reads targets', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'backtrack-night-'));
  const configPath = path.join(tmp, 'backtrack.config.json');
  fs.writeFileSync(configPath, JSON.stringify({
    targets: [{ repo: 'owner/fork', sonarProjectKey: 'owner_fork', branch: 'main', testCmd: 'npm test' }],
  }));
  const cfg = loadConfig(configPath);
  assert.strictEqual(cfg.targets.length, 1);
  assert.strictEqual(cfg.targets[0].repo, 'owner/fork');
  assert.strictEqual(cfg.attackTimeoutMs, 2000);
  assert.strictEqual(cfg.slowMs, 100);
  assert.strictEqual(cfg.fixedMs, 10);
  assert.strictEqual(cfg.fuzzCount, 20000);
  assert.strictEqual(cfg.worktreesRoot, undefined);
  assert.strictEqual(cfg.watchIntervalMinutes, 15);
  fs.rmSync(tmp, { recursive: true, force: true });
});

test('loadConfig reads optional worktreesRoot and watchIntervalMinutes', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'backtrack-night-'));
  const configPath = path.join(tmp, 'backtrack.config.json');
  fs.writeFileSync(configPath, JSON.stringify({
    targets: [{ repo: 'owner/fork', sonarProjectKey: 'owner_fork' }],
    worktreesRoot: 'D:/tmp/worktrees',
    watchIntervalMinutes: 5,
  }));
  const cfg = loadConfig(configPath);
  assert.strictEqual(cfg.worktreesRoot, 'D:/tmp/worktrees');
  assert.strictEqual(cfg.watchIntervalMinutes, 5);
  fs.rmSync(tmp, { recursive: true, force: true });
});

test('ensureWorktreeDependencies junctions target node_modules into worktree', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'backtrack-wtdeps-'));
  try {
    const target = path.join(tmp, 'target');
    const worktree = path.join(tmp, 'worktree');
    const nightDir = path.join(tmp, 'night');
    fs.mkdirSync(path.join(target, 'node_modules', 'pkg'), { recursive: true });
    fs.writeFileSync(path.join(target, 'node_modules', 'pkg', 'index.js'), 'module.exports = 1;\n');
    fs.mkdirSync(worktree, { recursive: true });
    fs.mkdirSync(nightDir, { recursive: true });

    ensureWorktreeDependencies(target, worktree, nightDir, 'case123');

    const linked = path.join(worktree, 'node_modules');
    assert.ok(fs.existsSync(linked));
    const stat = fs.lstatSync(linked);
    assert.ok(stat.isSymbolicLink() || stat.isDirectory());
    const content = fs.readFileSync(path.join(linked, 'pkg', 'index.js'), 'utf8');
    assert.match(content, /module\.exports/);

    const logPath = path.join(nightDir, 'night.log');
    assert.ok(fs.existsSync(logPath));
    const log = fs.readFileSync(logPath, 'utf8');
    assert.match(log, /WORKTREE_DEPS case=case123 linked=node_modules/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('ensureWorktreeDependencies is a no-op when worktree already has node_modules', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'backtrack-wtdeps-'));
  try {
    const target = path.join(tmp, 'target');
    const worktree = path.join(tmp, 'worktree');
    const nightDir = path.join(tmp, 'night');
    fs.mkdirSync(path.join(target, 'node_modules'), { recursive: true });
    fs.mkdirSync(path.join(worktree, 'node_modules'), { recursive: true });
    fs.writeFileSync(path.join(worktree, 'node_modules', 'marker.txt'), 'keep');
    fs.mkdirSync(nightDir, { recursive: true });

    ensureWorktreeDependencies(target, worktree, nightDir, 'case999');

    assert.strictEqual(fs.readFileSync(path.join(worktree, 'node_modules', 'marker.txt'), 'utf8'), 'keep');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('isTransientCaseFailure classifies network/timeout/provider errors', () => {
  assert.strictEqual(isTransientCaseFailure(Object.assign(new Error('fetch failed'), { code: 'ECONNRESET' })), true);
  assert.strictEqual(isTransientCaseFailure(new Error('provider 502 bad gateway')), true);
  assert.strictEqual(isTransientCaseFailure(new Error('timeout after 900000ms')), true);
  assert.strictEqual(isTransientCaseFailure(new Error('SonarQube API error 503 unavailable')), true);
  assert.strictEqual(isTransientCaseFailure(new Error('syntax error in regex')), false);
});

function mkTmpDir(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function writeConfig(dir: string, extra: Record<string, unknown> = {}): string {
  const configPath = path.join(dir, 'backtrack.config.json');
  fs.writeFileSync(configPath, JSON.stringify({
    targets: [{ repo: 'owner/fork', sonarProjectKey: 'owner_fork', branch: 'main', testCmd: 'npm test', localPath: dir }],
    watchIntervalMinutes: 15,
    ...extra,
  }));
  return configPath;
}

function makeCase(id: string) {
  return {
    id,
    repo: 'owner/fork',
    file: 'src/a.ts',
    line: 1,
    pattern: '(a+)+$',
    flags: '',
    sonarIssueKey: `SONAR:${id}`,
    source: 'scan' as const,
    sonarRule: 'javascript:S5852',
  };
}

test('runNight with until loops watch ticks, re-scouts, rechecks gates, retries transient cases, and logs WATCH_TICK', async () => {
  const tmp = mkTmpDir('backtrack-watch-');
  const prevCwd = process.cwd();
  const prevNight = process.env.BACKTRACK_NIGHT;
  const prevSim = process.env.BACKTRACK_SIMULATE;
  const prevDrill = process.env.BACKTRACK_DRILL;
  delete process.env.BACKTRACK_SIMULATE;
  delete process.env.BACKTRACK_DRILL;
  process.env.BACKTRACK_NIGHT = 'night-watch-test';
  process.chdir(tmp);
  try {
    const configPath = writeConfig(tmp, { watchIntervalMinutes: 1 });
    let nowMs = Date.parse('2026-01-01T00:00:00Z');
    const sleeps: number[] = [];
    const sleep = async (ms: number) => { sleeps.push(ms); nowMs += ms; };
    const now = () => new Date(nowMs);

    let scoutCalls = 0;
    const scoutFn = async () => {
      scoutCalls++;
      if (scoutCalls === 1) return [makeCase('caseA')];
      if (scoutCalls === 2) return [makeCase('caseA'), makeCase('caseB')];
      return [makeCase('caseA'), makeCase('caseB')];
    };

    let fixCallsA = 0;
    const fixWithTirion = async ({ caseRecord }: any) => {
      if (caseRecord.id === 'caseA') {
        fixCallsA++;
        if (fixCallsA === 1) throw new Error('timeout after 900000ms'); // transient
      }
      return { ok: true, newSource: '(a)+$', newFlags: '', sessionId: 's1', outcome: 'fixed', exitCode: 0, attempts: 1, changedFiles: [caseRecord.file] };
    };

    const prosecute = async () => ({ confirmed: true, beforeMs: 1200, attack: 'aaa!', attackLength: 4, growth: [{ len: 10, ms: 1 }], reachability: { label: 'internal', reason: 'test' } });
    const witness = async () => ({ safe: true, attackFixed: true, afterMs: 0.2, equivalence: { verdict: 'equivalent' as const, examples: [] as string[], reason: '' }, testsPass: true, newSource: '(a)+$' });

    let gateStatus: 'OK' | 'ERROR' | 'NONE' = 'ERROR';
    let mergeCalls = 0;
    const createSonar = () => ({
      issues: async () => [],
      gate: async () => gateStatus,
      waitForAnalysis: async () => gateStatus,
    });
    const createGit = () => ({
      fetch() {},
      checkout() {},
      runGit() { return { status: 0, stdout: '', stderr: '' }; },
      worktreeAdd() { return 'wt'; },
      worktreeRemove() {},
      forCwd() { return this; },
      commit() {},
      push() {},
      openPr() { return { number: 7, url: 'https://github.com/o/r/pull/7', headRefName: 'b', title: 't' }; },
      merge() { mergeCalls++; },
      label() {},
      comment() {},
    } as any);

    // deadline allows a couple of ticks
    const deadlineIso = new Date(Date.parse('2026-01-01T00:02:30Z')).toISOString();
    await runNight({ configPath, until: deadlineIso, dryRun: true }, {
      now, sleep, scout: scoutFn as any, prosecute: prosecute as any, witness: witness as any,
      fixWithTirion: fixWithTirion as any, createSonar: createSonar as any, createGit: createGit as any,
      writeMorningReport: async () => ({ htmlPath: '', mdPath: '' }) as any,
    });

    const log = fs.readFileSync(path.join(tmp, 'runs', 'night-watch-test', 'night.log'), 'utf8');
    assert.match(log, /WATCH_TICK n=1 open_prs=\d+ retried=\d+ new_cases=\d+/);
    assert.match(log, /new_cases=1/);
    assert.ok(fixCallsA >= 2, `expected caseA fix retried, got ${fixCallsA}`);
    const report = JSON.parse(fs.readFileSync(path.join(tmp, 'runs', 'night-watch-test', 'report.json'), 'utf8'));
    const caseIds = report.cases.map((c: any) => c.id);
    assert.ok(caseIds.includes('caseA'));
    // caseB discovered during rescout
    assert.ok(caseIds.includes('caseB'));
    assert.match(log, /NIGHT_END/);
    // merge not expected in dryRun; gate recheck path exercised by dryRun counting open PRs only
    assert.strictEqual(mergeCalls, 0);
    assert.strictEqual(gateStatus, 'ERROR');
  } finally {
    process.chdir(prevCwd);
    if (prevNight === undefined) delete process.env.BACKTRACK_NIGHT; else process.env.BACKTRACK_NIGHT = prevNight;
    if (prevSim === undefined) delete process.env.BACKTRACK_SIMULATE; else process.env.BACKTRACK_SIMULATE = prevSim;
    if (prevDrill === undefined) delete process.env.BACKTRACK_DRILL; else process.env.BACKTRACK_DRILL = prevDrill;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('runNight retries transient case failures at most 2 more times then marks failed', async () => {
  const tmp = mkTmpDir('backtrack-retry-case-');
  const prevCwd = process.cwd();
  const prevNight = process.env.BACKTRACK_NIGHT;
  delete process.env.BACKTRACK_SIMULATE;
  delete process.env.BACKTRACK_DRILL;
  process.env.BACKTRACK_NIGHT = 'night-retry-case';
  process.chdir(tmp);
  try {
    const configPath = writeConfig(tmp, { watchIntervalMinutes: 1 });
    let nowMs = Date.parse('2026-01-01T00:00:00Z');
    const sleep = async (ms: number) => { nowMs += ms; };
    const now = () => new Date(nowMs);
    const scoutFn = async () => [makeCase('caseX')];
    let fixCalls = 0;
    const fixWithTirion = async () => {
      fixCalls++;
      throw new Error('timeout after 900000ms');
    };
    const prosecute = async () => ({ confirmed: true, beforeMs: 1200, attack: 'aaa!', attackLength: 4, growth: [{ len: 10, ms: 1 }], reachability: { label: 'internal', reason: 'test' } });
    const witness = async () => ({ safe: true, attackFixed: true, afterMs: 0.2, equivalence: { verdict: 'equivalent' as const, examples: [] as string[], reason: '' }, testsPass: true, newSource: '(a)+$' });
    const createSonar = () => ({ issues: async () => [], gate: async () => 'NONE' as const, waitForAnalysis: async () => 'NONE' as const });
    const createGit = () => ({
      fetch() {}, checkout() {}, runGit() { return { status: 0, stdout: '', stderr: '' }; },
      worktreeAdd() { return 'wt'; }, worktreeRemove() {}, forCwd() { return this; },
      commit() {}, push() {}, openPr() { return { number: 1, url: 'u', headRefName: 'b', title: 't' }; },
      merge() {}, label() {}, comment() {},
    } as any);
    const deadlineIso = new Date(Date.parse('2026-01-01T00:10:00Z')).toISOString();
    await runNight({ configPath, until: deadlineIso, dryRun: true }, {
      now, sleep, scout: scoutFn as any, prosecute: prosecute as any, witness: witness as any,
      fixWithTirion: fixWithTirion as any, createSonar: createSonar as any, createGit: createGit as any,
      writeMorningReport: async () => ({ htmlPath: '', mdPath: '' }) as any,
    });
    // 1 initial + 2 retries = 3 attempts
    assert.strictEqual(fixCalls, 3);
    const report = JSON.parse(fs.readFileSync(path.join(tmp, 'runs', 'night-retry-case', 'report.json'), 'utf8'));
    const c = report.cases.find((x: any) => x.id === 'caseX');
    assert.ok(c);
    assert.strictEqual(c.decision, 'failed');
    const log = fs.readFileSync(path.join(tmp, 'runs', 'night-retry-case', 'night.log'), 'utf8');
    assert.match(log, /CASE_TRANSIENT case=caseX attempt=1/);
    assert.match(log, /CASE_TRANSIENT case=caseX attempt=2/);
    assert.match(log, /CASE_FAILED case=caseX/);
  } finally {
    process.chdir(prevCwd);
    if (prevNight === undefined) delete process.env.BACKTRACK_NIGHT; else process.env.BACKTRACK_NIGHT = prevNight;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('runNight waits out network errors with backoff and logs NETWORK_WAIT/NETWORK_BACK', async () => {
  const tmp = mkTmpDir('backtrack-netwait-');
  const prevCwd = process.cwd();
  const prevNight = process.env.BACKTRACK_NIGHT;
  delete process.env.BACKTRACK_SIMULATE;
  delete process.env.BACKTRACK_DRILL;
  process.env.BACKTRACK_NIGHT = 'night-netwait';
  process.chdir(tmp);
  try {
    const configPath = writeConfig(tmp, { watchIntervalMinutes: 15 });
    let nowMs = Date.parse('2026-01-01T00:00:00Z');
    const sleeps: number[] = [];
    const sleep = async (ms: number) => { sleeps.push(ms); nowMs += ms; };
    const now = () => new Date(nowMs);
    let scoutCalls = 0;
    const scoutFn = async () => {
      scoutCalls++;
      if (scoutCalls === 1) throw Object.assign(new Error('getaddrinfo ENOTFOUND sonarcloud.io'), { code: 'ENOTFOUND' });
      return [makeCase('caseN')];
    };
    const fixWithTirion = async () => ({ ok: true, newSource: '(a)+$', newFlags: '', sessionId: 's1', outcome: 'fixed', exitCode: 0, attempts: 1, changedFiles: ['src/a.ts'] });
    const prosecute = async () => ({ confirmed: true, beforeMs: 1200, attack: 'aaa!', attackLength: 4, growth: [{ len: 10, ms: 1 }], reachability: { label: 'internal', reason: 'test' } });
    const witness = async () => ({ safe: true, attackFixed: true, afterMs: 0.2, equivalence: { verdict: 'equivalent' as const, examples: [] as string[], reason: '' }, testsPass: true, newSource: '(a)+$' });
    const createSonar = () => ({ issues: async () => [], gate: async () => 'NONE' as const, waitForAnalysis: async () => 'NONE' as const });
    const createGit = () => ({
      fetch() {}, checkout() {}, runGit() { return { status: 0, stdout: '', stderr: '' }; },
      worktreeAdd() { return 'wt'; }, worktreeRemove() {}, forCwd() { return this; },
      commit() {}, push() {}, openPr() { return { number: 1, url: 'u', headRefName: 'b', title: 't' }; },
      merge() {}, label() {}, comment() {},
    } as any);

    await runNight({ configPath, dryRun: true }, {
      now, sleep, scout: scoutFn as any, prosecute: prosecute as any, witness: witness as any,
      fixWithTirion: fixWithTirion as any, createSonar: createSonar as any, createGit: createGit as any,
      writeMorningReport: async () => ({ htmlPath: '', mdPath: '' }) as any,
    });

    const log = fs.readFileSync(path.join(tmp, 'runs', 'night-netwait', 'night.log'), 'utf8');
    assert.match(log, /NETWORK_WAIT attempt=1 wait=30/);
    assert.match(log, /NETWORK_BACK attempt=1/);
    assert.ok(sleeps.includes(30_000), `expected 30s backoff sleep, got ${JSON.stringify(sleeps)}`);
    const report = JSON.parse(fs.readFileSync(path.join(tmp, 'runs', 'night-netwait', 'report.json'), 'utf8'));
    assert.strictEqual(report.cases.length, 1);
    assert.strictEqual(report.cases[0].id, 'caseN');
  } finally {
    process.chdir(prevCwd);
    if (prevNight === undefined) delete process.env.BACKTRACK_NIGHT; else process.env.BACKTRACK_NIGHT = prevNight;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('runNight stops cleanly at deadline during network wait (no crash)', async () => {
  const tmp = mkTmpDir('backtrack-netdeadline-');
  const prevCwd = process.cwd();
  const prevNight = process.env.BACKTRACK_NIGHT;
  delete process.env.BACKTRACK_SIMULATE;
  delete process.env.BACKTRACK_DRILL;
  process.env.BACKTRACK_NIGHT = 'night-netdeadline';
  process.chdir(tmp);
  try {
    const configPath = writeConfig(tmp, { watchIntervalMinutes: 1 });
    let nowMs = Date.parse('2026-01-01T00:00:00Z');
    const sleep = async (ms: number) => { nowMs += ms; };
    const now = () => new Date(nowMs);
    const scoutFn = async () => { throw Object.assign(new Error('fetch failed'), { code: 'ECONNRESET' }); };
    const createSonar = () => ({ issues: async () => [], gate: async () => 'NONE' as const, waitForAnalysis: async () => 'NONE' as const });
    const createGit = () => ({}) as any;
    // deadline only 45s away, first backoff is 30s then next 60s but capped to remaining
    const deadlineIso = new Date(Date.parse('2026-01-01T00:00:45Z')).toISOString();
    await runNight({ configPath, until: deadlineIso, dryRun: true }, {
      now, sleep, scout: scoutFn as any, createSonar: createSonar as any, createGit: createGit as any,
      writeMorningReport: async () => ({ htmlPath: '', mdPath: '' }) as any,
    });
    const log = fs.readFileSync(path.join(tmp, 'runs', 'night-netdeadline', 'night.log'), 'utf8');
    assert.match(log, /NETWORK_WAIT attempt=1/);
    // should not have crashed; should end cleanly
    assert.match(log, /NIGHT_END/);
    const report = JSON.parse(fs.readFileSync(path.join(tmp, 'runs', 'night-netdeadline', 'report.json'), 'utf8'));
    assert.ok(report.cases.every((c: any) => c.decision !== 'failed'));
  } finally {
    process.chdir(prevCwd);
    if (prevNight === undefined) delete process.env.BACKTRACK_NIGHT; else process.env.BACKTRACK_NIGHT = prevNight;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('runNight skips witness and records Tirion failure reason when fix is not ok', async () => {
  const tmp = mkTmpDir('backtrack-fixfail-');
  const prevCwd = process.cwd();
  const prevNight = process.env.BACKTRACK_NIGHT;
  delete process.env.BACKTRACK_SIMULATE;
  delete process.env.BACKTRACK_DRILL;
  process.env.BACKTRACK_NIGHT = 'night-fixfail';
  process.chdir(tmp);
  try {
    const configPath = writeConfig(tmp, { watchIntervalMinutes: 15 });
    let nowMs = Date.parse('2026-01-01T00:00:00Z');
    const sleep = async (ms: number) => { nowMs += ms; };
    const now = () => new Date(nowMs);
    const scoutFn = async () => [makeCase('caseFixFail')];

    let witnessCalls = 0;
    const witnessFn = async () => {
      witnessCalls++;
      return { safe: true, attackFixed: true, afterMs: 0.2, equivalence: { verdict: 'equivalent' as const, examples: [] as string[], reason: '' }, testsPass: true, newSource: '(a)+$' };
    };
    const fixWithTirion = async ({ caseRecord }: any) => ({
      ok: false,
      sessionId: 'sess_perm',
      outcome: 'cancelled',
      exitCode: 1,
      attempts: 2,
      changedFiles: [],
      error: 'permission request denied by mode',
      newSource: undefined,
      newFlags: undefined,
    });
    const prosecute = async () => ({ confirmed: true, beforeMs: 1200, attack: 'aaa!', attackLength: 4, growth: [{ len: 10, ms: 1 }], reachability: { label: 'internal', reason: 'test' } });
    const createSonar = () => ({ issues: async () => [], gate: async () => 'NONE' as const, waitForAnalysis: async () => 'NONE' as const });

    const gitRuns: string[][] = [];
    const createGit = () => ({
      fetch() {},
      checkout() {},
      runGit(args: string[]) { gitRuns.push(args); return { status: 0, stdout: '', stderr: '' }; },
      worktreeAdd(dir: string) { fs.mkdirSync(dir, { recursive: true }); return 'wt'; },
      worktreeRemove() {},
      forCwd() { return this; },
      commit() {},
      push() {},
      openPr() { return { number: 1, url: 'u', headRefName: 'b', title: 't' }; },
      merge() {},
      label() {},
      comment() {},
    } as any);

    await runNight({ configPath, dryRun: true }, {
      now, sleep, scout: scoutFn as any, prosecute: prosecute as any, witness: witnessFn as any,
      fixWithTirion: fixWithTirion as any, createSonar: createSonar as any, createGit: createGit as any,
      writeMorningReport: async () => ({ htmlPath: '', mdPath: '' }) as any,
    });

    assert.strictEqual(witnessCalls, 0, 'witness must not run when fix failed');

    const report = JSON.parse(fs.readFileSync(path.join(tmp, 'runs', 'night-fixfail', 'report.json'), 'utf8'));
    const c = report.cases.find((x: any) => x.id === 'caseFixFail');
    assert.ok(c);
    assert.strictEqual(c.decision, 'failed');
    assert.deepStrictEqual(c.reasons, ['Tirion did not produce a fix (cancelled after a permission request)']);
    assert.strictEqual(c.tirionAttempts, 2);
    assert.strictEqual(c.tests, 'skipped');

    const log = fs.readFileSync(path.join(tmp, 'runs', 'night-fixfail', 'night.log'), 'utf8');
    assert.match(log, /FIX_FAILED case=caseFixFail attempts=2 reason=Tirion did not produce a fix \(cancelled after a permission request\)/);
    assert.doesNotMatch(log, /WITNESS_START case=caseFixFail/);

    // the worktree file was reset
    assert.ok(gitRuns.some((a) => a[0] === 'checkout' && a[1] === '--' && a[2] === 'src/a.ts'));
  } finally {
    process.chdir(prevCwd);
    if (prevNight === undefined) delete process.env.BACKTRACK_NIGHT; else process.env.BACKTRACK_NIGHT = prevNight;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('runNight logs exactly one DECIDED line when witness rejects', async () => {
  const tmp = mkTmpDir('backtrack-decided-');
  const prevCwd = process.cwd();
  const prevNight = process.env.BACKTRACK_NIGHT;
  delete process.env.BACKTRACK_SIMULATE;
  process.env.BACKTRACK_NIGHT = 'night-decided';
  try {
    process.chdir(tmp);
    const configPath = writeConfig(tmp, { targets: [{ repo: 'owner/fork', sonarProjectKey: 'owner_fork', branch: 'main', testCmd: 'npm test', localPath: tmp }] });
    const c = makeCase('dec1');
    const scoutFn = async () => [c];
    const now = () => new Date('2026-01-01T00:00:00Z');
    const sleep = async () => {};
    const prosecute = async () => ({ confirmed: true, beforeMs: 1200, attack: 'aaa', attackLength: 3, growth: [{ len: 10, ms: 100 }], reachability: { label: 'unknown', reason: 'x' } });
    // Witness rejects: attack not fixed / not safe -> decide() will park as needs-human.
    const witnessFn = async () => ({
      safe: false,
      attackFixed: false,
      afterMs: 1200,
      equivalence: { verdict: 'different' as const, examples: ['a'], reason: 'changed' },
      testsPass: true,
      newSource: '(a+)+$',
    });
    const fixWithTirion = async () => ({ ok: true, newSource: '(a+)+$', newFlags: '', sessionId: 's1', outcome: 'fixed', exitCode: 0, attempts: 1, changedFiles: ['src/a.ts'] });
    const createSonar = () => ({ issues: async () => [], gate: async () => 'NONE' as const, waitForAnalysis: async () => 'NONE' as const });
    const createGit = () => ({
      fetch() {}, checkout() {}, runGit() { return ''; }, worktreeAdd() {}, worktreeRemove() {}, forCwd() { return this; },
      commit() {}, push() {}, openPr() { return { number: 1, url: 'u', headRefName: 'b', title: 't' }; },
      merge() {}, label() {}, comment() {},
    } as any);

    await runNight({ configPath, dryRun: true }, {
      now, sleep, scout: scoutFn as any, prosecute: prosecute as any, witness: witnessFn as any,
      fixWithTirion: fixWithTirion as any, createSonar: createSonar as any, createGit: createGit as any,
      writeMorningReport: async () => ({ htmlPath: '', mdPath: '' }) as any,
    });

    const log = fs.readFileSync(path.join(tmp, 'runs', 'night-decided', 'night.log'), 'utf8');
    const decidedLines = log.split(/\r?\n/).filter((l) => l.includes('DECIDED case=dec1'));
    assert.strictEqual(decidedLines.length, 1);
    assert.match(decidedLines[0], /DECIDED case=dec1 decision=/);
    assert.match(decidedLines[0], /reasons=/);

    const events = fs.readFileSync(path.join(tmp, 'runs', 'night-decided', 'events.jsonl'), 'utf8')
      .trim().split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l));
    const decidedEvents = events.filter((e: any) => e.event === 'DECIDED' && e.caseId === 'dec1');
    assert.strictEqual(decidedEvents.length, 1);
    assert.strictEqual(typeof decidedEvents[0].decision, 'string');
    assert.ok(decidedEvents[0].decision.length > 0);
    assert.ok(Array.isArray(decidedEvents[0].reasons));
  } finally {
    process.chdir(prevCwd);
    if (prevNight === undefined) delete process.env.BACKTRACK_NIGHT;
    else process.env.BACKTRACK_NIGHT = prevNight;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('runNight records witness.json with testsOutput and exit code', async () => {
  const tmp = mkTmpDir('backtrack-witnessout-');
  const prevCwd = process.cwd();
  const prevNight = process.env.BACKTRACK_NIGHT;
  delete process.env.BACKTRACK_SIMULATE;
  delete process.env.BACKTRACK_DRILL;
  process.env.BACKTRACK_NIGHT = 'night-witnessout';
  process.chdir(tmp);
  try {
    const configPath = writeConfig(tmp, { watchIntervalMinutes: 15 });
    let nowMs = Date.parse('2026-01-01T00:00:00Z');
    const sleep = async (ms: number) => { nowMs += ms; };
    const now = () => new Date(nowMs);
    const scoutFn = async () => [makeCase('caseW')];
    const fixWithTirion = async ({ caseRecord }: any) => ({ ok: true, newSource: '(a)+$', newFlags: '', sessionId: 's1', outcome: 'fixed', exitCode: 0, attempts: 1, changedFiles: [caseRecord.file] });
    const prosecute = async () => ({ confirmed: true, beforeMs: 1200, attack: 'aaa!', attackLength: 4, growth: [{ len: 10, ms: 1 }], reachability: { label: 'internal', reason: 'test' } });
    const witnessFn = async () => ({
      safe: true,
      attackFixed: true,
      afterMs: 0.2,
      equivalence: { verdict: 'equivalent' as const, examples: [] as string[], reason: '' },
      testsPass: false,
      testsExitCode: 2,
      testsOutput: 'FAIL src/x.test.ts\nAssertionError: nope',
      newSource: '(a)+$',
    });
    const createSonar = () => ({ issues: async () => [], gate: async () => 'NONE' as const, waitForAnalysis: async () => 'NONE' as const });
    const createGit = () => ({
      fetch() {}, checkout() {}, runGit() { return { status: 0, stdout: '', stderr: '' }; },
      worktreeAdd(dir: string) { fs.mkdirSync(dir, { recursive: true }); return 'wt'; }, worktreeRemove() {}, forCwd() { return this; },
      commit() {}, push() {}, openPr() { return { number: 1, url: 'u', headRefName: 'b', title: 't' }; },
      merge() {}, label() {}, comment() {},
    } as any);

    await runNight({ configPath, dryRun: true }, {
      now, sleep, scout: scoutFn as any, prosecute: prosecute as any, witness: witnessFn as any,
      fixWithTirion: fixWithTirion as any, createSonar: createSonar as any, createGit: createGit as any,
      writeMorningReport: async () => ({ htmlPath: '', mdPath: '' }) as any,
    });

    const witnessJson = JSON.parse(fs.readFileSync(path.join(tmp, 'runs', 'night-witnessout', 'cases', 'caseW', 'witness.json'), 'utf8')) as { testsOutput?: string; testsExitCode?: number; testsPass?: boolean };
    assert.equal(witnessJson.testsPass, false);
    assert.equal(witnessJson.testsExitCode, 2);
    assert.match(String(witnessJson.testsOutput), /FAIL src\/x\.test\.ts/);
  } finally {
    process.chdir(prevCwd);
    if (prevNight === undefined) delete process.env.BACKTRACK_NIGHT; else process.env.BACKTRACK_NIGHT = prevNight;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('pr step marks case needs-human when commit is blocked by a target hook', async () => {
  const tmp = mkTmpDir('backtrack-hook-blocked-');
  const prevCwd = process.cwd();
  const prevNight = process.env.BACKTRACK_NIGHT;
  delete process.env.BACKTRACK_SIMULATE;
  delete process.env.BACKTRACK_DRILL;
  process.env.BACKTRACK_NIGHT = 'night-hook-blocked';
  process.chdir(tmp);
  try {
    const configPath = writeConfig(tmp, { watchIntervalMinutes: 15 });
    let nowMs = Date.parse('2026-01-01T00:00:00Z');
    const sleep = async (ms: number) => { nowMs += ms; };
    const now = () => new Date(nowMs);
    const scoutFn = async () => [makeCase('caseHook')];
    const fixWithTirion = async ({ caseRecord }: any) => ({
      ok: true, newSource: '(a)+$', newFlags: '', sessionId: 's1', outcome: 'fixed', exitCode: 0, attempts: 1, changedFiles: [caseRecord.file],
    });
    const prosecute = async () => ({ confirmed: true, beforeMs: 1200, attack: 'aaa!', attackLength: 4, growth: [{ len: 10, ms: 1 }], reachability: { label: 'internal', reason: 'test' } });
    const witnessFn = async () => ({ safe: true, attackFixed: true, afterMs: 0.2, equivalence: { verdict: 'equivalent' as const, examples: [] as string[], reason: '' }, testsPass: true, newSource: '(a)+$' });
    const createSonar = () => ({ issues: async () => [], gate: async () => 'NONE' as const, waitForAnalysis: async () => 'NONE' as const });
    let openPrCalls = 0;
    const createGit = () => ({
      fetch() {},
      checkout() {},
      runGit() { return { status: 0, stdout: '', stderr: '' }; },
      worktreeAdd(dir: string) { fs.mkdirSync(dir, { recursive: true }); return 'wt'; },
      worktreeRemove() {},
      forCwd() { return this; },
      commit() {
        throw new HookBlockedError(
          "git commit blocked by pre-commit hook: '.' is not recognized as an internal or external command",
          'pre-commit',
          "'.' is not recognized as an internal or external command\npre-commit hook failed",
        );
      },
      push() {},
      openPr() { openPrCalls++; return { number: 1, url: 'u', headRefName: 'b', title: 't' }; },
      merge() {},
      label() {},
      comment() {},
    } as any);

    await runNight({ configPath, dryRun: false }, {
      now, sleep, scout: scoutFn as any, prosecute: prosecute as any, witness: witnessFn as any,
      fixWithTirion: fixWithTirion as any, createSonar: createSonar as any, createGit: createGit as any,
      writeMorningReport: async () => ({ htmlPath: '', mdPath: '' }) as any,
    });

    const report = JSON.parse(fs.readFileSync(path.join(tmp, 'runs', 'night-hook-blocked', 'report.json'), 'utf8'));
    const c = report.cases.find((x: any) => x.id === 'caseHook');
    assert.ok(c);
    assert.strictEqual(c.decision, 'needs-human');
    assert.ok(c.reasons.some((r: string) => r.includes("the target's pre-commit hook blocked the commit")));
    assert.ok(c.reasons.some((r: string) => r.includes("not recognized as an internal or external command")));
    assert.strictEqual(c.pr, undefined);
    assert.strictEqual(openPrCalls, 0);

    const log = fs.readFileSync(path.join(tmp, 'runs', 'night-hook-blocked', 'night.log'), 'utf8');
    assert.match(log, /HOOK_BLOCKED case=caseHook hook=pre-commit/);
    assert.match(log, /DECIDED case=caseHook decision=needs-human/);
  } finally {
    process.chdir(prevCwd);
    if (prevNight === undefined) delete process.env.BACKTRACK_NIGHT; else process.env.BACKTRACK_NIGHT = prevNight;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('runNight copies tirion artifacts from worktree into run case dir', async () => {
  const tmp = mkTmpDir('backtrack-tirion-copy-');
  const prevCwd = process.cwd();
  const prevNight = process.env.BACKTRACK_NIGHT;
  delete process.env.BACKTRACK_SIMULATE;
  delete process.env.BACKTRACK_DRILL;
  process.env.BACKTRACK_NIGHT = 'night-tirion-copy';
  process.chdir(tmp);
  try {
    const configPath = writeConfig(tmp, { watchIntervalMinutes: 15 });
    let nowMs = Date.parse('2026-01-01T00:00:00Z');
    const sleep = async (ms: number) => { nowMs += ms; };
    const now = () => new Date(nowMs);
    const scoutFn = async () => [makeCase('caseCopy')];

    const fixWithTirion = async ({ caseRecord, worktree }: any) => {
      const caseDir = path.join(worktree, '.backtrack', 'cases', caseRecord.id);
      const attemptDir = path.join(caseDir, 'attempt-1');
      fs.mkdirSync(attemptDir, { recursive: true });
      fs.writeFileSync(path.join(attemptDir, 'tirion-task.md'), '# task\n', 'utf-8');
      fs.writeFileSync(path.join(caseDir, 'tirion-result.json'), JSON.stringify({
        caseId: caseRecord.id,
        ok: true,
        outcome: 'ok',
        exitCode: 0,
        sessionId: 'sess_copy',
        attempts: 1,
        attemptRecords: [{ attempt: 1, ok: true, outcome: 'ok', exitCode: 0, sessionId: 'sess_copy', changedFiles: [caseRecord.file], newSource: '(a)+$', newFlags: '', error: null, stdout: '', stderr: '' }],
        changedFiles: [caseRecord.file],
        newSource: '(a)+$',
        newFlags: '',
        error: null,
        stdout: '',
        stderr: '',
      }, null, 2) + '\n', 'utf-8');
      return { ok: true, newSource: '(a)+$', newFlags: '', sessionId: 'sess_copy', outcome: 'ok', exitCode: 0, attempts: 1, changedFiles: [caseRecord.file] };
    };

    const prosecute = async () => ({ confirmed: true, beforeMs: 1200, attack: 'aaa!', attackLength: 4, growth: [{ len: 10, ms: 1 }], reachability: { label: 'internal', reason: 'test' } });
    const witnessFn = async () => ({ safe: true, attackFixed: true, afterMs: 0.2, equivalence: { verdict: 'equivalent' as const, examples: [] as string[], reason: '' }, testsPass: true, newSource: '(a)+$' });
    const createSonar = () => ({ issues: async () => [], gate: async () => 'NONE' as const, waitForAnalysis: async () => 'NONE' as const });
    const createGit = () => ({
      fetch() {},
      checkout() {},
      runGit() { return { status: 0, stdout: '', stderr: '' }; },
      worktreeAdd(dir: string) { fs.mkdirSync(dir, { recursive: true }); return 'wt'; },
      worktreeRemove() {},
      forCwd() { return this; },
      commit() {},
      push() {},
      openPr() { return { number: 1, url: 'u', headRefName: 'b', title: 't' }; },
      merge() {},
      label() {},
      comment() {},
    } as any);

    await runNight({ configPath, dryRun: true }, {
      now, sleep, scout: scoutFn as any, prosecute: prosecute as any, witness: witnessFn as any,
      fixWithTirion: fixWithTirion as any, createSonar: createSonar as any, createGit: createGit as any,
      writeMorningReport: async () => ({ htmlPath: '', mdPath: '' }) as any,
    });

    const caseDir = path.join(tmp, 'runs', 'night-tirion-copy', 'cases', 'caseCopy');
    const resultPath = path.join(caseDir, 'tirion-result.json');
    assert.ok(fs.existsSync(resultPath), 'tirion-result.json should be copied into run case dir');
    const saved = JSON.parse(fs.readFileSync(resultPath, 'utf8'));
    assert.equal(saved.caseId, 'caseCopy');
    assert.equal(saved.attempts, 1);
    assert.equal(Array.isArray(saved.attemptRecords), true);
    const taskPath = path.join(caseDir, 'attempt-1', 'tirion-task.md');
    assert.ok(fs.existsSync(taskPath), 'attempt-1/tirion-task.md should be copied into run case dir');
    const task = fs.readFileSync(taskPath, 'utf8');
    assert.match(task, /# task/);
  } finally {
    process.chdir(prevCwd);
    if (prevNight === undefined) delete process.env.BACKTRACK_NIGHT; else process.env.BACKTRACK_NIGHT = prevNight;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
