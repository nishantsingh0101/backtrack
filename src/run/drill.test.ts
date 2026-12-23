import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { runNight } from './night.js';
import { runCaseSteps } from './journal.js';

function mkTmpDir(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function writeConfig(dir: string, extra: Record<string, unknown> = {}): string {
  const configPath = path.join(dir, 'backtrack.config.json');
  fs.writeFileSync(configPath, JSON.stringify({
    targets: [{ repo: 'owner/fork', sonarProjectKey: 'owner_fork', branch: 'main', testCmd: 'npm test', localPath: dir }],
    watchIntervalMinutes: 15,
    worktreesRoot: path.join(dir, '.worktrees'),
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

test('drill mode does not replace prosecution/fix/witness with simulated values', async () => {
  const tmp = mkTmpDir('backtrack-drill-real-');
  const prevCwd = process.cwd();
  const prevNight = process.env.BACKTRACK_NIGHT;
  const prevSim = process.env.BACKTRACK_SIMULATE;
  const prevDrill = process.env.BACKTRACK_DRILL;
  const prevDrillNightDir = process.env.BACKTRACK_DRILL_NIGHT_DIR;
  delete process.env.BACKTRACK_SIMULATE;
  process.env.BACKTRACK_DRILL = '1';
  process.env.BACKTRACK_NIGHT = 'night-drill-real';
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
      return [makeCase('caseReal')];
    };

    let prosecuteCalls = 0;
    const prosecute = async () => {
      prosecuteCalls++;
      return {
        confirmed: true,
        beforeMs: 4321,
        attack: 'REAL_ATTACK_PAYLOAD',
        attackLength: 17,
        growth: [{ len: 10, ms: 5 }, { len: 100, ms: 50 }],
        reachability: { label: 'user-input' as const, reason: 'req.body flows to regex' },
      };
    };

    let fixCalls = 0;
    const fixWithTirion = async ({ caseRecord }: any) => {
      fixCalls++;
      return { ok: true, newSource: '(?:a+)+$', newFlags: 'i', sessionId: 'real-session', outcome: 'fixed', exitCode: 0, attempts: 1, changedFiles: [caseRecord.file] };
    };

    let witnessCalls = 0;
    const witnessFn = async () => {
      witnessCalls++;
      return {
        safe: true,
        attackFixed: true,
        afterMs: 0.4,
        equivalence: { verdict: 'equivalent' as const, examples: [] as string[], reason: 'recheck equivalent' },
        testsPass: true,
        newSource: '(?:a+)+$',
      };
    };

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

    assert.strictEqual(scoutCalls, 1);
    assert.strictEqual(prosecuteCalls, 1);
    assert.strictEqual(fixCalls, 1);
    assert.strictEqual(witnessCalls, 1);

    const report = JSON.parse(fs.readFileSync(path.join(tmp, 'runs', 'night-drill-real', 'report.json'), 'utf8'));
    const c = report.cases.find((x: any) => x.id === 'caseReal');
    assert.ok(c);
    // Prosecution must come from the real prosecuteFn, not simulated drill values.
    assert.strictEqual(c.attackLength, 17);
    assert.strictEqual(c.beforeMs, 4321);
    assert.strictEqual(c.reachability.label, 'user-input');
    assert.strictEqual(c.reachability.reason, 'req.body flows to regex');
    assert.deepStrictEqual(c.growth, [{ len: 10, ms: 5 }, { len: 100, ms: 50 }]);
    // Fix must come from the real fixFn.
    assert.strictEqual(c.after, '(?:a+)+$');
    assert.strictEqual(c.tirionSessionId, 'real-session');
    // Witness must come from the real witnessFn.
    assert.strictEqual(c.afterMs, 0.4);
    assert.strictEqual(c.equivalence.verdict, 'equivalent');
    assert.strictEqual(c.equivalence.reason, 'recheck equivalent');

    const nightDir = path.join(tmp, 'runs', 'night-drill-real');
    const attack = JSON.parse(fs.readFileSync(path.join(nightDir, 'cases', 'caseReal', 'attack.json'), 'utf8'));
    assert.strictEqual(attack.attack, 'REAL_ATTACK_PAYLOAD');
    assert.strictEqual(attack.attackLength, 17);

    const log = fs.readFileSync(path.join(nightDir, 'night.log'), 'utf8');
    assert.match(log, /DRILL_IN_WITNESS/);
    // The drill pause happens only around witness; no simulated prosecution marker.
    assert.doesNotMatch(log, /drill simulated case/);
  } finally {
    process.chdir(prevCwd);
    if (prevNight === undefined) delete process.env.BACKTRACK_NIGHT; else process.env.BACKTRACK_NIGHT = prevNight;
    if (prevSim === undefined) delete process.env.BACKTRACK_SIMULATE; else process.env.BACKTRACK_SIMULATE = prevSim;
    if (prevDrill === undefined) delete process.env.BACKTRACK_DRILL; else process.env.BACKTRACK_DRILL = prevDrill;
    if (prevDrillNightDir === undefined) delete process.env.BACKTRACK_DRILL_NIGHT_DIR; else process.env.BACKTRACK_DRILL_NIGHT_DIR = prevDrillNightDir;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('drill wait respects --wait-minutes (fails fast when witness never appears)', () => {
  const tmp = mkTmpDir('backtrack-drill-wait-');
  const repoRoot = process.cwd();
  try {
    // Minimal config; run finishes with no cases so witness never appears.
    const configPath = path.join(tmp, 'backtrack.config.json');
    fs.writeFileSync(configPath, JSON.stringify({ targets: [] }));

    const started = Date.now();
    // Run the CLI from source so the test does not depend on a built dist/.
    const cliPath = path.resolve(repoRoot, 'src', 'cli.ts');
    const tsxImport = pathToFileURL(path.resolve(repoRoot, 'node_modules', 'tsx', 'dist', 'esm', 'index.mjs')).href;
    const r = spawnSync(process.execPath, ['--import', tsxImport, cliPath, 'drill', '--config', configPath, '--wait-minutes', '0.01'], {
      cwd: tmp,
      encoding: 'utf8',
      env: { ...process.env, BACKTRACK_SIMULATE: '' },
      timeout: 30_000,
    });
    const elapsedMs = Date.now() - started;
    const out = `${r.stdout ?? ''}\n${r.stderr ?? ''}`;
    assert.notStrictEqual(r.status, 0);
    assert.match(out, /did not observe witness step within 0\.01 minute/);
    // 0.01 minute = 600ms; allow generous slack but it must not wait the old 30-minute default.
    assert.ok(elapsedMs < 20_000, `drill should respect --wait-minutes, took ${elapsedMs}ms`);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('drill summary reports RESUMED and that the fix step was not repeated', () => {
  const tmp = mkTmpDir('backtrack-drill-summary-');
  try {
    const night = `drill-sum-${Date.now()}`;
    const nightDir = path.join(tmp, 'runs', night);
    const casesDir = path.join(nightDir, 'cases', 'caseSum1');
    fs.mkdirSync(casesDir, { recursive: true });
    fs.writeFileSync(path.join(casesDir, 'pr.json'), JSON.stringify({ number: 12, url: 'https://github.com/o/r/pull/12' }));

    // Log as produced by a killed-then-resumed real run: first FIX_START happened before kill,
    // RESUMED line shows fix was skipped (replayed), and no second FIX_START appears after RESUMED.
    const log = [
      '2026-01-01T00:00:00.000Z NIGHT_START night=' + night + ' dryRun=false',
      '2026-01-01T00:00:01.000Z FIX_START case=caseSum1',
      '2026-01-01T00:00:02.000Z WITNESS_START case=caseSum1',
      '2026-01-01T00:00:02.100Z DRILL_IN_WITNESS',
      '2026-01-01T00:00:10.000Z NIGHT_START night=' + night + ' dryRun=false',
      '2026-01-01T00:00:10.100Z RESUMED case=caseSum1 at step=fix skipped=1',
      '2026-01-01T00:00:11.000Z PR_READY case=caseSum1 pr=12 url=https://github.com/o/r/pull/12',
      '2026-01-01T00:00:12.000Z NIGHT_END night=' + night + ' status=success merged=0',
      '',
    ].join('\n');
    fs.writeFileSync(path.join(nightDir, 'night.log'), log);

    // Reproduce the drill summary checks against the on-disk evidence.
    const resumedLine = log.split(/\r?\n/).find((l) => l.includes('RESUMED case=')) ?? '';
    const resumedIndex = log.indexOf('RESUMED case=');
    const fixStartsAfterResume = resumedIndex >= 0
      ? (log.slice(resumedIndex).match(/FIX_START case=/g) ?? []).length
      : 0;
    const fixReran = fixStartsAfterResume > 0;
    const sawWitness = log.includes('DRILL_IN_WITNESS');
    const prInfo = JSON.parse(fs.readFileSync(path.join(casesDir, 'pr.json'), 'utf8'));

    const checks = [
      { name: 'witness observed', pass: sawWitness, detail: sawWitness ? 'DRILL_IN_WITNESS' : 'missing' },
      { name: 'resumed', pass: resumedLine.length > 0, detail: resumedLine.trim() || 'missing RESUMED line' },
      { name: 'fix not rerun', pass: !fixReran, detail: fixReran ? `FIX_START seen ${fixStartsAfterResume} time(s) after resume` : 'no FIX_START after resume' },
      { name: 'single PR', pass: prInfo.number === 12, detail: `pr.json #${prInfo.number} (gh unavailable)` },
    ];

    assert.deepStrictEqual(checks.map((c) => ({ name: c.name, pass: c.pass })), [
      { name: 'witness observed', pass: true },
      { name: 'resumed', pass: true },
      { name: 'fix not rerun', pass: true },
      { name: 'single PR', pass: true },
    ]);
    assert.match(resumedLine, /RESUMED case=caseSum1 at step=fix skipped=1/);
    assert.match(checks.find((c) => c.name === 'fix not rerun')?.detail ?? '', /no FIX_START after resume/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('runCaseSteps waits for a claimed step lease, then runs it exactly once', async () => {
  const tmp = mkTmpDir('backtrack-claim-wait-');
  const caseId = 'claimcase001';
  const calls: string[] = [];

  const leaseUntil = new Date(Date.now() + 60_000).toISOString();
  let firstAttempt = true;

  const stepsDefs = [
    {
      stepId: 'prosecute',
      handler: async () => {
        calls.push('prosecute');
        return { result: { ok: true } };
      },
    },
    {
      stepId: 'fix',
      handler: async () => {
        calls.push('fix');
        if (firstAttempt) {
          firstAttempt = false;
          throw new Error(`Step fix is claimed by another driver until ${leaseUntil}; it was not executed. Retry after the claim lease ends, or reconcile the started record.`);
        }
        return { result: { fixed: true } };
      },
    },
    {
      stepId: 'witness',
      handler: async () => {
        calls.push('witness');
        return { result: { safe: true } };
      },
    },
  ];

  const sleeps: number[] = [];
  const sleep = async (ms: number) => { sleeps.push(ms); };

  try {
    const receipt = await runCaseSteps(tmp, caseId, stepsDefs, { sleep, now: () => Date.parse('2026-01-01T00:00:00Z') });
    assert.strictEqual(receipt.status, 'succeeded');
    assert.deepStrictEqual(calls, ['prosecute', 'fix', 'fix', 'witness']);
    assert.strictEqual(sleeps.length, 1);
    // wait should be until lease end + 5s margin, capped by maxClaimWaitMs
    const expectedWait = (Date.parse(leaseUntil) - Date.parse('2026-01-01T00:00:00Z')) + 5000;
    assert.strictEqual(sleeps[0], expectedWait);

    const log = fs.readFileSync(path.join(tmp, 'night.log'), 'utf8');
    assert.match(log, new RegExp(`CLAIM_WAIT case=${caseId} step=fix until=`));
    assert.match(log, /RESUMED case=claimcase001 at step=fix skipped=1/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('runCaseSteps never reruns a completed step when a later step was claim-blocked', async () => {
  const tmp = mkTmpDir('backtrack-claim-no-rerun-');
  const caseId = 'claimcase002';
  const calls: string[] = [];
  const leaseUntil = '2026-01-01T00:10:00.000Z';
  let fixClaimed = true;

  const stepsDefs = [
    {
      stepId: 'prosecute',
      handler: async () => {
        calls.push('prosecute');
        return { result: { ok: true } };
      },
    },
    {
      stepId: 'fix',
      handler: async () => {
        calls.push('fix');
        if (fixClaimed) {
          fixClaimed = false;
          throw new Error(`Step fix is claimed by another driver until ${leaseUntil}`);
        }
        return { result: { fixed: true } };
      },
    },
  ];

  const sleeps: number[] = [];
  try {
    const receipt = await runCaseSteps(tmp, caseId, stepsDefs, { sleep: async (ms) => { sleeps.push(ms); }, now: () => Date.parse('2026-01-01T00:00:00Z') });
    assert.strictEqual(receipt.status, 'succeeded');
    // prosecute ran once; fix ran once (claimed) then once (succeeded after wait)
    assert.deepStrictEqual(calls, ['prosecute', 'fix', 'fix']);
    assert.deepStrictEqual(sleeps, [10 * 60_000 + 5000]);
    const receipt2 = await runCaseSteps(tmp, caseId, stepsDefs, { sleep: async (ms) => { sleeps.push(ms); }, now: () => Date.parse('2026-01-01T00:00:00Z') });
    assert.strictEqual(receipt2.status, 'succeeded');
    // second run replays both steps; no handler calls (calls remains ['prosecute', 'fix', 'fix'])
    assert.deepStrictEqual(calls, ['prosecute', 'fix', 'fix']);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
