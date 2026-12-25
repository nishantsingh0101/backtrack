import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { writeEventJsonl } from './log.js';

test('verify-log --all with temp runs dir: one intact night, one tampered night, exits with 1', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'backtrack-verify-log-'));
  const repoRoot = process.cwd();
  try {
    // Create two night directories
    const night1 = path.join(tmp, '2026-01-01');
    const night2 = path.join(tmp, '2026-01-02');
    fs.mkdirSync(night1, { recursive: true });
    fs.mkdirSync(night2, { recursive: true });
    
    // Write valid events to night1
    writeEventJsonl(night1, { event: 'TEST1', data: 'first' });
    
    // Write valid events to night2, then tamper with one
    writeEventJsonl(night2, { event: 'TEST2', data: 'valid' });
    
    // Now tamper with night2 by modifying a line
    const eventsPath = path.join(night2, 'events.jsonl');
    const content = fs.readFileSync(eventsPath, 'utf-8');
    const lines = content.trim().split('\n');
    if (lines.length >= 1) {
      const parsed = JSON.parse(lines[0]);
      parsed.data = 'TAMPERED';
      lines[0] = JSON.stringify(parsed);
      fs.writeFileSync(eventsPath, lines.join('\n') + '\n', 'utf-8');
    }
    
    // Run the CLI from source using tsx
    const cliPath = path.resolve(repoRoot, 'src', 'cli.ts');
    const tsxImport = pathToFileURL(path.resolve(repoRoot, 'node_modules', 'tsx', 'dist', 'esm', 'index.mjs')).href;
    const r = spawnSync(process.execPath, ['--import', tsxImport, cliPath, 'verify-log', '--all', tmp], {
      cwd: tmp,
      encoding: 'utf8',
    });
    
    const out = (r.stdout ?? '') + (r.stderr ?? '');
    
    // Should have two lines of output (one per night)
    const linesOutput = out.trim().split('\n');
    
    // Check that we have output for both nights
    const hasNight1Output = linesOutput.some(l => l.includes('2026-01-01'));
    const hasNight2Output = linesOutput.some(l => l.includes('2026-01-02'));
    
    assert.ok(hasNight1Output, 'Should have output for 2026-01-01');
    assert.ok(hasNight2Output, 'Should have output for 2026-01-02');
    
    // Should contain BROKEN for night2
    assert.ok(out.includes('BROKEN'), 'Should have BROKEN line');
    assert.strictEqual(r.status, 1, 'Should exit with code 1 due to broken night');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('verify-log --all with empty dir: exits 1 and prints No events.jsonl found', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'backtrack-verify-log-empty-'));
  const repoRoot = process.cwd();
  try {
    // Create an empty runs directory (no events.jsonl files)
    const night = path.join(tmp, '2026-01-01');
    fs.mkdirSync(night, { recursive: true });
    
    // Run the CLI from source using tsx
    const cliPath = path.resolve(repoRoot, 'src', 'cli.ts');
    const tsxImport = pathToFileURL(path.resolve(repoRoot, 'node_modules', 'tsx', 'dist', 'esm', 'index.mjs')).href;
    const r = spawnSync(process.execPath, ['--import', tsxImport, cliPath, 'verify-log', '--all', tmp], {
      cwd: tmp,
      encoding: 'utf8',
    });
    
    const out = (r.stdout ?? '') + (r.stderr ?? '');
    assert.ok(out.includes('No events.jsonl found'), 'Should print No events.jsonl found message');
    assert.strictEqual(r.status, 1, 'Should exit with code 1');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('verify-log --all with path argument uses that path', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'backtrack-verify-log-path-'));
  const repoRoot = process.cwd();
  try {
    // Create runs directory in a specific location
    const runsDir = path.join(tmp, 'my-runs');
    const night = path.join(runsDir, '2026-01-01');
    fs.mkdirSync(night, { recursive: true });
    writeEventJsonl(night, { event: 'TEST', data: 'value' });
    
    // Run the CLI with --all and the custom path
    const cliPath = path.resolve(repoRoot, 'src', 'cli.ts');
    const tsxImport = pathToFileURL(path.resolve(repoRoot, 'node_modules', 'tsx', 'dist', 'esm', 'index.mjs')).href;
    const r = spawnSync(process.execPath, ['--import', tsxImport, cliPath, 'verify-log', '--all', runsDir], {
      cwd: tmp,
      encoding: 'utf8',
    });
    
    const out = (r.stdout ?? '') + (r.stderr ?? '');
    assert.ok(out.includes('2026-01-01'), 'Should find the night in custom path');
    assert.strictEqual(r.status, 0, 'Should exit with code 0 for valid file');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('verify-log single file form still works', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'backtrack-verify-log-single-'));
  const repoRoot = process.cwd();
  try {
    // Create a single events.jsonl file
    const night = path.join(tmp, '2026-01-01');
    fs.mkdirSync(night, { recursive: true });
    writeEventJsonl(night, { event: 'TEST', data: 'value' });
    
    const eventsPath = path.join(night, 'events.jsonl');
    
    // Run the CLI with single file
    const cliPath = path.resolve(repoRoot, 'src', 'cli.ts');
    const tsxImport = pathToFileURL(path.resolve(repoRoot, 'node_modules', 'tsx', 'dist', 'esm', 'index.mjs')).href;
    const r = spawnSync(process.execPath, ['--import', tsxImport, cliPath, 'verify-log', eventsPath], {
      cwd: tmp,
      encoding: 'utf8',
    });
    
    const out = (r.stdout ?? '') + (r.stderr ?? '');
    assert.ok(out.includes('OK'), 'Should have OK output');
    assert.strictEqual(r.status, 0, 'Should exit with code 0 for valid file');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('verify-log single file with tampered file exits 1', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'backtrack-verify-log-single-tampered-'));
  const repoRoot = process.cwd();
  try {
    // Create a single events.jsonl file
    const night = path.join(tmp, '2026-01-01');
    fs.mkdirSync(night, { recursive: true });
    writeEventJsonl(night, { event: 'TEST', data: 'valid' });
    
    const eventsPath = path.join(night, 'events.jsonl');
    
    // Tamper with the file
    let content = fs.readFileSync(eventsPath, 'utf-8');
    let lines = content.trim().split('\n');
    if (lines.length >= 1) {
      const parsed = JSON.parse(lines[0]);
      parsed.data = 'TAMPERED';
      lines[0] = JSON.stringify(parsed);
      fs.writeFileSync(eventsPath, lines.join('\n') + '\n', 'utf-8');
    }
    
    // Run the CLI with single file
    const cliPath = path.resolve(repoRoot, 'src', 'cli.ts');
    const tsxImport = pathToFileURL(path.resolve(repoRoot, 'node_modules', 'tsx', 'dist', 'esm', 'index.mjs')).href;
    const r = spawnSync(process.execPath, ['--import', tsxImport, cliPath, 'verify-log', eventsPath], {
      cwd: tmp,
      encoding: 'utf8',
    });
    
    const out = (r.stdout ?? '') + (r.stderr ?? '');
    assert.ok(out.includes('BROKEN'), 'Should have BROKEN output');
    assert.strictEqual(r.status, 1, 'Should exit with code 1 for tampered file');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('verify-log: all-unchained file returns lastTime', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'backtrack-verify-log-all-unchained-'));
  const repoRoot = process.cwd();
  try {
    // Create a night directory
    const night = path.join(tmp, '2026-01-01');
    fs.mkdirSync(night, { recursive: true });
    
    // Write events without using writeEventJsonl so they stay unchained
    const eventsPath = path.join(night, 'events.jsonl');
    const lines = [
      JSON.stringify({ timestamp: '2026-01-01T10:00:00.000Z', event: 'TEST1', data: 'first' }),
      JSON.stringify({ timestamp: '2026-01-01T11:00:00.000Z', event: 'TEST2', data: 'second' }),
      JSON.stringify({ timestamp: '2026-01-01T12:00:00.000Z', event: 'TEST3', data: 'third' })
    ];
    fs.writeFileSync(eventsPath, lines.join('\n') + '\n', 'utf-8');
    
    // Test verifyLogFile returns lastTime
    const { verifyLogFile } = await import('./verify-log.js');
    const result = verifyLogFile(eventsPath);
    assert.strictEqual(result.lastTime, '2026-01-01T12:00:00.000Z', 'Should return last timestamp');
    
    // Test CLI output for all-unchained file
    const cliPath = path.resolve(repoRoot, 'src', 'cli.ts');
    const tsxImport = pathToFileURL(path.resolve(repoRoot, 'node_modules', 'tsx', 'dist', 'esm', 'index.mjs')).href;
    const r = spawnSync(process.execPath, ['--import', tsxImport, cliPath, 'verify-log', eventsPath], {
      cwd: tmp,
      encoding: 'utf8',
    });
    
    const out = (r.stdout ?? '') + (r.stderr ?? '');
    assert.ok(out.includes('NOT CHAINED:'), 'Should have NOT CHAINED output');
    assert.ok(out.includes('first 2026-01-01T10:00:00.000Z'), 'Should have first time');
    assert.ok(out.includes('last 2026-01-01T12:00:00.000Z'), 'Should have last time');
    assert.strictEqual(r.status, 0, 'Should exit with code 0 for all-unchained file');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('verify-log: mixed old and chained lines shows chain stats', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'backtrack-verify-log-mixed-'));
  const repoRoot = process.cwd();
  try {
    // Create a night directory
    const night = path.join(tmp, '2026-01-01');
    fs.mkdirSync(night, { recursive: true });
    
    // Write 2 unchained lines first
    const eventsPath = path.join(night, 'events.jsonl');
    const unchainedLines = [
      JSON.stringify({ timestamp: '2026-01-01T10:00:00.000Z', event: 'OLD1', data: 'first' }),
      JSON.stringify({ timestamp: '2026-01-01T11:00:00.000Z', event: 'OLD2', data: 'second' })
    ];
    fs.writeFileSync(eventsPath, unchainedLines.join('\n') + '\n', 'utf-8');
    
    // Now add a chained event using writeEventJsonl
    writeEventJsonl(night, { event: 'CHAINED1', data: 'third' });
    
    // Re-read the file to get the new path
    const eventsPathAfter = path.join(night, 'events.jsonl');
    
    // Test CLI output for mixed file
    const cliPath = path.resolve(repoRoot, 'src', 'cli.ts');
    const tsxImport = pathToFileURL(path.resolve(repoRoot, 'node_modules', 'tsx', 'dist', 'esm', 'index.mjs')).href;
    const r = spawnSync(process.execPath, ['--import', tsxImport, cliPath, 'verify-log', eventsPathAfter], {
      cwd: tmp,
      encoding: 'utf8',
    });
    
    const out = (r.stdout ?? '') + (r.stderr ?? '');
    assert.ok(out.includes('OK:'), 'Should have OK output');
    assert.ok(out.includes('chain intact'), 'Should mention chain intact');
    assert.ok(out.includes('2 chained'), 'Should show 2 chained lines (CHAIN_START + event)');
    assert.ok(out.includes('2 written before hash chaining'), 'Should show 2 written before hash chaining');
    assert.strictEqual(r.status, 0, 'Should exit with code 0 for mixed file');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});