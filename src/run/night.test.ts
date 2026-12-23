import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { loadConfig, ensureWorktreeDependencies } from './night.js';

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
    // The linked location should resolve to the same content.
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

    // Should not overwrite existing node_modules
    assert.strictEqual(fs.readFileSync(path.join(worktree, 'node_modules', 'marker.txt'), 'utf8'), 'keep');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

