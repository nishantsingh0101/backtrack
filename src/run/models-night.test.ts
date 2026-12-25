import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { loadConfig, runNight } from './night.js';
import { classifyOutcome } from '../fixer/models.js';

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

test('quota outcome triggers one model switch and one retry', async () => {
  const tmp = mkTmpDir('backtrack-models-');
  const prevCwd = process.cwd();
  const prevNight = process.env.BACKTRACK_NIGHT;
  delete process.env.BACKTRACK_SIMULATE;
  delete process.env.BACKTRACK_DRILL;
  process.env.BACKTRACK_NIGHT = 'night-models-test';
  process.chdir(tmp);
  try {
    const configPath = writeConfig(tmp, {
      models: [
        { profile: 'nvidia', model: 'model-a' },
        { profile: 'nvidia', model: 'model-b' },
      ],
    });

    let nowMs = Date.parse('2026-01-01T00:00:00Z');
    const sleep = async (ms: number) => { nowMs += ms; };
    const now = () => new Date(nowMs);

    let fixCallCount = 0;
    const fixWithTirion = async (input: any) => {
      fixCallCount++;
      const quotaResult = {
        ok: false,
        outcome: 'failed',
        error: 'provider request failed: 429 Too Many Requests',
        exitCode: 1,
        attempts: 1,
        changedFiles: [],
        sessionId: 'sess-quota',
      };
      const successResult = {
        ok: true,
        newSource: '(a)+$',
        newFlags: '',
        sessionId: 'sess-ok',
        outcome: 'fixed',
        exitCode: 0,
        attempts: 1,
        changedFiles: ['src/a.ts'],
        model: input.rotation ? `${input.rotation.current().profile}/${input.rotation.current().model}` : undefined,
      };

      const result = fixCallCount === 1 ? quotaResult : successResult;

      // Mirror real fixer behavior: report outcome to rotation and emit switch callback.
      if (input.rotation) {
        const switchInfo = input.rotation.report(classifyOutcome({ ...result }));
        if (switchInfo.switched && input.onModelSwitch) {
          input.onModelSwitch({ from: switchInfo.from!, to: switchInfo.to!, reason: switchInfo.reason! });
        }
      }
      return result;
    };

    const prosecute = async () => ({
      confirmed: true,
      beforeMs: 1200,
      attack: 'aaa!',
      attackLength: 4,
      growth: [{ len: 10, ms: 1 }],
      reachability: { label: 'internal' as const, reason: 'test' },
    });

    const witness = async () => ({
      safe: true,
      attackFixed: true,
      afterMs: 0.2,
      equivalence: { verdict: 'equivalent' as const, examples: [], reason: '' },
      testsPass: true,
      newSource: '(a)+$',
      testsOutput: '',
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
      now, sleep, scout: async () => [makeCase('caseQuota')],
      prosecute: prosecute as any,
      witness: witness as any,
      fixWithTirion: fixWithTirion as any,
      createSonar: createSonar as any,
      createGit: createGit as any,
      writeMorningReport: async () => ({ htmlPath: '', mdPath: '' }) as any,
    });

    assert.strictEqual(fixCallCount, 2, 'fixFn should be called twice (quota then retry)');

    const nightLog = fs.readFileSync(path.join(tmp, 'runs', 'night-models-test', 'night.log'), 'utf8');
    const switchLines = nightLog.split(/\r?\n/).filter((l) => l.includes('MODEL_SWITCH'));
    const retryLines = nightLog.split(/\r?\n/).filter((l) => l.includes('QUOTA_RETRY'));
    assert.strictEqual(switchLines.length, 1, `expected exactly one MODEL_SWITCH, got: ${switchLines.join('\n')}`);
    assert.strictEqual(retryLines.length, 1, `expected exactly one QUOTA_RETRY, got: ${retryLines.join('\n')}`);
    assert.match(switchLines[0], /from=nvidia\/model-a to=nvidia\/model-b reason=quota/);
    assert.match(retryLines[0], /case=caseQuota model=nvidia\/model-b/);

    const report = JSON.parse(fs.readFileSync(path.join(tmp, 'runs', 'night-models-test', 'report.json'), 'utf8'));
    const caseEntry = report.cases.find((c: any) => c.id === 'caseQuota');
    assert.ok(caseEntry, 'case entry should exist');
    assert.deepStrictEqual(caseEntry.models, ['nvidia/model-b']);
  } finally {
    process.chdir(prevCwd);
    if (prevNight === undefined) delete process.env.BACKTRACK_NIGHT;
    else process.env.BACKTRACK_NIGHT = prevNight;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('loadConfig keeps refixRounds from config file', () => {
  const tmp = mkTmpDir('backtrack-loadcfg-');
  try {
    const configPath = path.join(tmp, 'backtrack.config.json');
    fs.writeFileSync(configPath, JSON.stringify({
      targets: [],
      refixRounds: 1,
    }));
    const config = loadConfig(configPath);
    assert.strictEqual(config.refixRounds, 1);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
