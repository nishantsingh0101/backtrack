import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { loadConfig, runNight } from './night.js';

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

test('witness refix loop runs when witness returns still-slow', async () => {
  const tmp = mkTmpDir('backtrack-refix-');
  const prevCwd = process.cwd();
  const prevNight = process.env.BACKTRACK_NIGHT;
  delete process.env.BACKTRACK_SIMULATE;
  delete process.env.BACKTRACK_DRILL;
  process.env.BACKTRACK_NIGHT = 'night-refix-test';
  process.chdir(tmp);
  try {
    const configPath = writeConfig(tmp);
    let nowMs = Date.parse('2026-01-01T00:00:00Z');
    const sleep = async (ms: number) => { nowMs += ms; };
    const now = () => new Date(nowMs);

    let witnessCallCount = 0;
    const witnessFn = async () => {
      witnessCallCount += 1;
      if (witnessCallCount === 1) {
        // First call: still-slow
        return {
          safe: false,
          attackFixed: false,
          afterMs: 2000,
          equivalence: { verdict: 'unprovable' as const, examples: [], reason: 'too complex' },
          testsPass: null,
          newSource: '(a+)+$',
          testsOutput: '',
        };
      }
      // Second call: passing
      return {
        safe: true,
        attackFixed: true,
        afterMs: 0.2,
        equivalence: { verdict: 'equivalent' as const, examples: [], reason: '' },
        testsPass: true,
        newSource: '(a)+$',
        testsOutput: '',
      };
    };

    let fixCallCount = 0;
    const fixWithTirion = async (input: any) => {
      fixCallCount++;
      // First call is from the fix step, should NOT have retryFacts (or it's empty)
      // Second call is from the refix loop, should have retryFacts starting with "Still slow"
      if (fixCallCount === 2) {
        const retryFacts = input.retryFacts || '';
        assert.ok(retryFacts.startsWith('Still slow'), `retryFacts should start with "Still slow", got: ${retryFacts.slice(0, 100)}`);
      }
      // Return ok: true so the refix loop can continue and get a passing witness result
      return { ok: true, newSource: '(a)+$', newFlags: '', sessionId: 'sess', outcome: 'fixed', exitCode: 0, attempts: 1, changedFiles: ['src/a.ts'] };
    };

    const prosecute = async () => ({
      confirmed: true,
      beforeMs: 1200,
      attack: 'aaa!',
      attackLength: 4,
      growth: [{ len: 10, ms: 1 }],
      reachability: { label: 'internal' as const, reason: 'test' },
    });

    const createSonar = () => ({
      issues: async () => [],
      gate: async () => 'NONE' as const,
      waitForAnalysis: async () => 'NONE' as const,
    });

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

    await runNight({ configPath, dryRun: false }, {
      now, sleep, scout: async () => [makeCase('caseRefix')],
      prosecute,
      witness: witnessFn as any,
      fixWithTirion: fixWithTirion as any,
      createSonar: createSonar as any,
      createGit: createGit as any,
      writeMorningReport: async () => ({ htmlPath: '', mdPath: '' }) as any,
    });

    // Assert fixFn was called twice (initial + 1 refix)
    assert.equal(fixCallCount, 2, 'fixFn should be called twice');

    // Check report.json has refixRounds 1
    const reportPath = path.join(tmp, 'runs', 'night-refix-test', 'report.json');
    const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
    const caseEntry = report.cases.find((c: any) => c.id === 'caseRefix');
    assert.ok(caseEntry, 'case entry should exist');
    assert.strictEqual(caseEntry.refixRounds, 1, 'refixRounds should be 1');

  } finally {
    process.chdir(prevCwd);
    if (prevNight === undefined) delete process.env.BACKTRACK_NIGHT;
    else process.env.BACKTRACK_NIGHT = prevNight;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('witness refix loop runs once when verdict is unprovable with attackFixed true', async () => {
  const tmp = mkTmpDir('backtrack-refix-unprovable-');
  const prevCwd = process.cwd();
  const prevNight = process.env.BACKTRACK_NIGHT;
  delete process.env.BACKTRACK_SIMULATE;
  delete process.env.BACKTRACK_DRILL;
  process.env.BACKTRACK_NIGHT = 'night-refix-unprovable';
  process.chdir(tmp);
  try {
    const configPath = writeConfig(tmp);
    let nowMs = Date.parse('2026-01-01T00:00:00Z');
    const sleep = async (ms: number) => { nowMs += ms; };
    const now = () => new Date(nowMs);

    let witnessCallCount = 0;
    const witnessFn = async () => {
      witnessCallCount += 1;
      // Returns unprovable with attackFixed true and testsPass true
      return {
        safe: true,
        attackFixed: true,
        afterMs: 0.2,
        equivalence: { verdict: 'unprovable' as const, examples: [], reason: 'too complex' },
        testsPass: true,
        newSource: '(a)+$',
        testsOutput: '',
      };
    };

    let fixCallCount = 0;
    const fixWithTirion = async () => {
      fixCallCount++;
      return { ok: true, newSource: '(a)+$', newFlags: '', sessionId: 'sess', outcome: 'fixed', exitCode: 0, attempts: 1, changedFiles: ['src/a.ts'] };
    };

    const prosecute = async () => ({
      confirmed: true,
      beforeMs: 1200,
      attack: 'aaa!',
      attackLength: 4,
      growth: [{ len: 10, ms: 1 }],
      reachability: { label: 'internal' as const, reason: 'test' },
    });

    const createSonar = () => ({
      issues: async () => [],
      gate: async () => 'NONE' as const,
      waitForAnalysis: async () => 'NONE' as const,
    });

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

    await runNight({ configPath, dryRun: false }, {
      now, sleep, scout: async () => [makeCase('caseUnprovable')],
      prosecute,
      witness: witnessFn as any,
      fixWithTirion: fixWithTirion as any,
      createSonar: createSonar as any,
      createGit: createGit as any,
      writeMorningReport: async () => ({ htmlPath: '', mdPath: '' }) as any,
    });

    // Assert fixFn was called once (no refix needed because attackFixed: true)
    assert.equal(fixCallCount, 1, 'fixFn should be called once');

    // Check report.json has refixRounds 0 (default)
    const reportPath = path.join(tmp, 'runs', 'night-refix-unprovable', 'report.json');
    const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
    const caseEntry = report.cases.find((c: any) => c.id === 'caseUnprovable');
    assert.ok(caseEntry, 'case entry should exist');
    // refixRounds defaults to 0 when not set
    assert.strictEqual(caseEntry.refixRounds, 0, 'refixRounds should be 0');

  } finally {
    process.chdir(prevCwd);
    if (prevNight === undefined) delete process.env.BACKTRACK_NIGHT;
    else process.env.BACKTRACK_NIGHT = prevNight;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});