import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { loadConfig } from './night.js';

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
  fs.rmSync(tmp, { recursive: true, force: true });
});

test('loadConfig reads optional worktreesRoot', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'backtrack-night-'));
  const configPath = path.join(tmp, 'backtrack.config.json');
  fs.writeFileSync(configPath, JSON.stringify({
    targets: [{ repo: 'owner/fork', sonarProjectKey: 'owner_fork' }],
    worktreesRoot: 'D:/tmp/worktrees',
  }));
  const cfg = loadConfig(configPath);
  assert.strictEqual(cfg.worktreesRoot, 'D:/tmp/worktrees');
  fs.rmSync(tmp, { recursive: true, force: true });
});

