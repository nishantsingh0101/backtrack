import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { runNight } from './night.js';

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

function baseDeps(overrides: Record<string, unknown> = {}) {
  return {
    createSonar: () => ({
      issues: async () => [],
      gate: async () => 'NONE' as const,
      waitForAnalysis: async () => 'NONE' as const,
    }),
    createGit: () => ({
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
    } as any),
    writeMorningReport: async () => ({ htmlPath: '', mdPath: '' }) as any,
    prosecute: async () => ({
      confirmed: true,
      beforeMs: 1200,
      attack: 'aaa!',
      attackLength: 4,
      growth: [{ len: 10, ms: 1 }],
      reachability: { label: 'internal' as const, reason: 'test' },
    }),
    ...overrides,
  } as any;
}

function readReport(tmp: string, night: string) {
  return JSON.parse(fs.readFileSync(path.join(tmp, 'runs', night, 'report.json'), 'utf8'));
}

function readNightLog(tmp: string, night: string): string {
  return fs.readFileSync(path.join(tmp, 'runs', night, 'night.log'), 'utf8');
}

test('costs accumulate from fake fix results', async () => {
  const tmp = mkTmpDir('backtrack-budget-acc-');
  const prevCwd = process.cwd();
  const prevNight = process.env.BACKTRACK_NIGHT;
  delete process.env.BACKTRACK_SIMULATE;
  delete process.env.BACKTRACK_DRILL;
  process.env.BACKTRACK_NIGHT = 'night-budget-acc';
  process.chdir(tmp);
  try {
    const configPath = writeConfig(tmp);
    let nowMs = Date.parse('2026-01-01T00:00:00Z');
    const sleep = async (ms: number) => { nowMs += ms; };
    const now = () => new Date(nowMs);

    let witnessCallCount = 0;
    const witnessFn = async () => {
      witnessCallCount++;
      if (witnessCallCount === 1) {
        return {
          safe: false, attackFixed: false, afterMs: 2000,
          equivalence: { verdict: 'unprovable' as const, examples: [], reason: 'too complex' },
          testsPass: null, newSource: '(a+)+$', testsOutput: '',
        };
      }
      return {
        safe: true, attackFixed: true, afterMs: 0.2,
        equivalence: { verdict: 'equivalent' as const, examples: [], reason: '' },
        testsPass: true, newSource: '(a)+$', testsOutput: '',
      };
    };

    let fixCallCount = 0;
    const fixWithTirion = async () => {
      fixCallCount++;
      const costUsd = fixCallCount === 1 ? 1.2 : 0.3;
      return { ok: true, newSource: '(a)+$', newFlags: '', sessionId: 'sess', outcome: 'fixed', exitCode: 0, attempts: 1, changedFiles: ['src/a.ts'], costUsd };
    };

    await runNight({ configPath, dryRun: false }, baseDeps({
      now, sleep,
      scout: async () => [makeCase('caseCost')],
      witness: witnessFn as any,
      fixWithTirion: fixWithTirion as any,
    }));

    const report = readReport(tmp, 'night-budget-acc');
    const c = report.cases.find((x: any) => x.id === 'caseCost');
    assert.ok(c, 'case exists');
    assert.equal(fixCallCount, 2);
    assert.equal(c.costUsd, 1.5);
    assert.equal(report.costUsd, 1.5);
  } finally {
    process.chdir(prevCwd);
    if (prevNight === undefined) delete process.env.BACKTRACK_NIGHT;
    else process.env.BACKTRACK_NIGHT = prevNight;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('per-case cap marks the case needs-human with the budget reason', async () => {
  const tmp = mkTmpDir('backtrack-budget-case-');
  const prevCwd = process.cwd();
  const prevNight = process.env.BACKTRACK_NIGHT;
  delete process.env.BACKTRACK_SIMULATE;
  delete process.env.BACKTRACK_DRILL;
  process.env.BACKTRACK_NIGHT = 'night-budget-case';
  process.chdir(tmp);
  try {
    const configPath = writeConfig(tmp, { maxUsdPerCase: 1.0 });
    let nowMs = Date.parse('2026-01-01T00:00:00Z');
    const sleep = async (ms: number) => { nowMs += ms; };
    const now = () => new Date(nowMs);

    let fixCallCount = 0;
    const fixWithTirion = async () => {
      fixCallCount++;
      return { ok: true, newSource: '(a)+$', newFlags: '', sessionId: 'sess', outcome: 'fixed', exitCode: 0, attempts: 1, changedFiles: ['src/a.ts'], costUsd: 1.5 };
    };

    const witnessFn = async () => ({
      safe: true, attackFixed: true, afterMs: 0.2,
      equivalence: { verdict: 'equivalent' as const, examples: [], reason: '' },
      testsPass: true, newSource: '(a)+$', testsOutput: '',
    });

    await runNight({ configPath, dryRun: false }, baseDeps({
      now, sleep,
      scout: async () => [makeCase('caseCap')],
      witness: witnessFn as any,
      fixWithTirion: fixWithTirion as any,
    }));

    const report = readReport(tmp, 'night-budget-case');
    const c = report.cases.find((x: any) => x.id === 'caseCap');
    assert.ok(c, 'case exists');
    assert.equal(c.decision, 'needs-human');
    assert.deepEqual(c.reasons, ['budget: case spent $1.50 of $1.00']);
    assert.equal(c.costUsd, 1.5);
    assert.equal(fixCallCount, 1, 'should not continue to refix after budget cap');
    const log = readNightLog(tmp, 'night-budget-case');
    assert.match(log, /CASE_BUDGET case=caseCap spent=1\.50 cap=1\.00/);
  } finally {
    process.chdir(prevCwd);
    if (prevNight === undefined) delete process.env.BACKTRACK_NIGHT;
    else process.env.BACKTRACK_NIGHT = prevNight;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('night cap stops new cases and NIGHT_END is still written', async () => {
  const tmp = mkTmpDir('backtrack-budget-night-');
  const prevCwd = process.cwd();
  const prevNight = process.env.BACKTRACK_NIGHT;
  delete process.env.BACKTRACK_SIMULATE;
  delete process.env.BACKTRACK_DRILL;
  process.env.BACKTRACK_NIGHT = 'night-budget-night';
  process.chdir(tmp);
  try {
    const configPath = writeConfig(tmp, { maxUsdPerNight: 1.0 });
    let nowMs = Date.parse('2026-01-01T00:00:00Z');
    const sleep = async (ms: number) => { nowMs += ms; };
    const now = () => new Date(nowMs);

    let fixCallCount = 0;
    const fixWithTirion = async () => {
      fixCallCount++;
      return { ok: true, newSource: '(a)+$', newFlags: '', sessionId: 'sess', outcome: 'fixed', exitCode: 0, attempts: 1, changedFiles: ['src/a.ts'], costUsd: 1.2 };
    };

    const witnessFn = async () => ({
      safe: true, attackFixed: true, afterMs: 0.2,
      equivalence: { verdict: 'equivalent' as const, examples: [], reason: '' },
      testsPass: true, newSource: '(a)+$', testsOutput: '',
    });

    await runNight({ configPath, dryRun: false }, baseDeps({
      now, sleep,
      scout: async () => [makeCase('case1'), makeCase('case2')],
      witness: witnessFn as any,
      fixWithTirion: fixWithTirion as any,
    }));

    const report = readReport(tmp, 'night-budget-night');
    assert.equal(report.cases.length, 1, 'only first case should be processed');
    assert.equal(report.cases[0].id, 'case1');
    assert.equal(report.costUsd, 1.2);
    assert.equal(fixCallCount, 1, 'only one fix call total');
    const log = readNightLog(tmp, 'night-budget-night');
    assert.match(log, /NIGHT_STOP reason=budget spent=1\.20 cap=1\.00/);
    assert.match(log, /NIGHT_END night=night-budget-night/);
    assert.deepEqual(report.budget, { night: 1.0 });
  } finally {
    process.chdir(prevCwd);
    if (prevNight === undefined) delete process.env.BACKTRACK_NIGHT;
    else process.env.BACKTRACK_NIGHT = prevNight;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('with no caps nothing changes', async () => {
  const tmp = mkTmpDir('backtrack-budget-none-');
  const prevCwd = process.cwd();
  const prevNight = process.env.BACKTRACK_NIGHT;
  delete process.env.BACKTRACK_SIMULATE;
  delete process.env.BACKTRACK_DRILL;
  process.env.BACKTRACK_NIGHT = 'night-budget-none';
  process.chdir(tmp);
  try {
    const configPath = writeConfig(tmp);
    let nowMs = Date.parse('2026-01-01T00:00:00Z');
    const sleep = async (ms: number) => { nowMs += ms; };
    const now = () => new Date(nowMs);

    let fixCallCount = 0;
    const fixWithTirion = async () => {
      fixCallCount++;
      return { ok: true, newSource: '(a)+$', newFlags: '', sessionId: 'sess', outcome: 'fixed', exitCode: 0, attempts: 1, changedFiles: ['src/a.ts'], costUsd: 0.7 };
    };

    const witnessFn = async () => ({
      safe: true, attackFixed: true, afterMs: 0.2,
      equivalence: { verdict: 'equivalent' as const, examples: [], reason: '' },
      testsPass: true, newSource: '(a)+$', testsOutput: '',
    });

    await runNight({ configPath, dryRun: false }, baseDeps({
      now, sleep,
      scout: async () => [makeCase('caseNoCap')],
      witness: witnessFn as any,
      fixWithTirion: fixWithTirion as any,
    }));

    const report = readReport(tmp, 'night-budget-none');
    const c = report.cases.find((x: any) => x.id === 'caseNoCap');
    assert.ok(c, 'case exists');
    assert.equal(c.reasons.some((r: string) => r.startsWith('budget:')), false);
    assert.equal(c.costUsd, 0.7);
    assert.equal(report.costUsd, 0.7);
    assert.equal(report.budget, undefined);
    assert.equal(fixCallCount, 1);
    const log = readNightLog(tmp, 'night-budget-none');
    assert.doesNotMatch(log, /CASE_BUDGET/);
    assert.doesNotMatch(log, /NIGHT_STOP reason=budget/);
  } finally {
    process.chdir(prevCwd);
    if (prevNight === undefined) delete process.env.BACKTRACK_NIGHT;
    else process.env.BACKTRACK_NIGHT = prevNight;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
