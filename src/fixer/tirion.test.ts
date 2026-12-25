import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { extractChangedFilesFromText, readRegexFromFile, modelArgs, ensureStoreKey } from './tirion.js';
import { ModelRotation } from './models.js';
import { resolveBin } from '../util/bin.js';

function makeTempFile(content: string, fileName = 'target.ts'): { dir: string; file: string } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'backtrack-tirion-'));
  const file = path.join(dir, fileName);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content, 'utf-8');
  return { dir, file };
}

test('readRegexFromFile returns the full regex for the real line with a / inside a character class', () => {
  const original =
    'export function detect(text: string): boolean {\n' +
    '  const re = /(?:modified|changed|edited|updated|wrote)(?:\\s*:\\s+|\\s+)([A-Za-z0-9_./\\\\-]+\\.[A-Za-z0-9]+)/;\n' +
    '  return re.test(text);\n' +
    '}\n';
  const updated = original.replace(
    '([A-Za-z0-9_./\\\\-]+\\.[A-Za-z0-9]+)',
    '([A-Za-z0-9_.\\\\/-]+\\.[A-Za-z0-9]+)',
  );
  const { dir, file } = makeTempFile(updated);
  try {
    const result = readRegexFromFile(
      dir,
      file,
      2,
      '(?:modified|changed|edited|updated|wrote)(?:\\s*:\\s+|\\s+)([A-Za-z0-9_./\\\\-]+\\.[A-Za-z0-9]+)',
    );
    assert.equal(result.error, undefined);
    assert.equal(
      result.newSource,
      '(?:modified|changed|edited|updated|wrote)(?:\\s*:\\s+|\\s+)([A-Za-z0-9_.\\\\/-]+\\.[A-Za-z0-9]+)',
    );
    assert.equal(result.newFlags, '');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('readRegexFromFile returns error when the flagged line is unchanged, even if another line has a different regex', () => {
  const content =
    'export function foo(): void {\n' +
    '  const target = /(a+)+$/;\n' +
    '  const other = /(b+)+$/;\n' +
    '  console.log(target, other);\n' +
    '}\n';
  const { dir, file } = makeTempFile(content);
  try {
    const result = readRegexFromFile(dir, file, 2, '(a+)+$');
    assert.equal(result.newSource, undefined);
    assert.equal(result.error, 'Tirion did not change the flagged regex');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('readRegexFromFile finds the new regex when Tirion moved it one line down', () => {
  const original =
    'export function foo(input: string): boolean {\n' +
    '  const re = /(a+)+$/;\n' +
    '  return re.test(input);\n' +
    '}\n';
  const updated =
    'export function foo(input: string): boolean {\n' +
    '  // rewritten\n' +
    '  const re = /(a+)$/;\n' +
    '  return re.test(input);\n' +
    '}\n';
  const { dir, file } = makeTempFile(updated);
  try {
    const result = readRegexFromFile(dir, file, 2, '(a+)+$');
    assert.equal(result.error, undefined);
    assert.equal(result.newSource, '(a+)$');
    assert.equal(result.newFlags, '');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('readRegexFromFile returns rewrite of the flagged literal when a line has multiple regex literals', () => {
  // Arrange
  const original = "x.replace(/hr/g, /(a+)+$/)\n";
  const updated = "x.replace(/hr/g, /a+$/)\n";
  const { dir, file } = makeTempFile(updated);

  try {
    // Act
    const result = readRegexFromFile(dir, file, 1, '(a+)+$', original);

    // Assert
    assert.equal(result.error, undefined);
    assert.equal(result.newSource, 'a+$');
    assert.equal(result.newFlags, '');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('readRegexFromFile returns error when flagged literal on multi-regex line is unchanged', () => {
  // Arrange
  const original = "x.replace(/hr/g, /(a+)+$/)\n";
  const updated = "x.replace(/hr/g, /(a+)+$/)\n";
  const { dir, file } = makeTempFile(updated);

  try {
    // Act
    const result = readRegexFromFile(dir, file, 1, '(a+)+$', original);

    // Assert
    assert.equal(result.newSource, undefined);
    assert.equal(result.error, 'Tirion did not change the flagged regex');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('readRegexFromFile keeps working for a line with a single literal', () => {
  // Arrange
  const original = "const re = /(a+)+$/g;\n";
  const updated = "const re = /a+$/g;\n";
  const { dir, file } = makeTempFile(updated);

  try {
    // Act
    const result = readRegexFromFile(dir, file, 1, '(a+)+$', original);

    // Assert
    assert.equal(result.error, undefined);
    assert.equal(result.newSource, 'a+$');
    assert.equal(result.newFlags, 'g');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('readRegexFromFile with originalContent null keeps first-literal behaviour', () => {
  // Arrange
  const updated = "x.replace(/hr/g, /a+$/)\n";
  const { dir, file } = makeTempFile(updated);

  try {
    // Act
    const result = readRegexFromFile(dir, file, 1, '(a+)+$', null);

    // Assert
    assert.equal(result.error, undefined);
    assert.equal(result.newSource, 'hr');
    assert.equal(result.newFlags, 'g');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

const OLD_CHANGE_RE = /(?:modified|changed|edited|updated|wrote)\s*:?\s+([A-Za-z0-9_./\\-]+\.[A-Za-z0-9]+)/gi;
const OLD_FILE_RE = /file\s*:?\s+([A-Za-z0-9_./\\-]+\.[A-Za-z0-9]+)/gi;

function oldExtractChangedFilesFromText(text: string): string[] {
  const files = new Set<string>();
  const patterns = [OLD_CHANGE_RE, OLD_FILE_RE];
  for (const re of patterns) {
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      const raw = m[1].replace(/\\/g, "/");
      files.add(raw);
    }
  }
  return [...files];
}

function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), t | 1);
    r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

test('extractChangedFilesFromText explicit cases', () => {
  const cases = [
    '',
    'modified: src/a.ts and file   b.js',
    'edited  src\\foo\\bar.ts',
    'WROTE: README.md',
    'file:foo.ts',
    'file   :   deep/nested/file.test.ts',
    'modified: a.ts changed: b.ts updated c.ts wrote d.ts edited: e.ts',
    'file x.ts file y.js modified z.ts',
    'no matches here',
    'modified: .hidden',
    'changed: a.b.c',
    'file: a/b/c.d.e',
  ];
  for (const input of cases) {
    assert.deepEqual(
      extractChangedFilesFromText(input),
      oldExtractChangedFilesFromText(input),
      `input=${JSON.stringify(input)}`,
    );
  }
});

test('extractChangedFilesFromText differential random (5000)', () => {
  const rand = mulberry32(0xc0ffee);
  const keywords = ['modified', 'changed', 'edited', 'updated', 'wrote', 'file', 'MODIFIED', 'File'];
  const alphabet = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789./\\-: \t_";
  for (let i = 0; i < 5000; i += 1) {
    const parts: string[] = [];
    const chunks = Math.floor(rand() * 6);
    for (let c = 0; c < chunks; c += 1) {
      if (rand() < 0.3) {
        parts.push(keywords[Math.floor(rand() * keywords.length)]);
        if (rand() < 0.5) parts.push(':');
        const spaces = 1 + Math.floor(rand() * 3);
        for (let s = 0; s < spaces; s += 1) parts.push(rand() < 0.2 ? '\t' : ' ');
      }
      const len = Math.floor(rand() * 20);
      for (let j = 0; j < len; j += 1) {
        parts.push(alphabet[Math.floor(rand() * alphabet.length)]);
      }
      if (rand() < 0.2) parts.push(' ');
    }
    const input = parts.join('');
    const expected = oldExtractChangedFilesFromText(input);
    const actual = extractChangedFilesFromText(input);
    assert.deepEqual(actual, expected, `iter=${i} input=${JSON.stringify(input)}`);
  }
});

test('modelArgs returns empty array when rotation is undefined', () => {
  assert.deepEqual(modelArgs(undefined), []);
});

test('ensureStoreKey reuses the same key from .backtrack/omega-store.key across fresh calls in same cwd', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'backtrack-storekey-'));
  const prevKey = process.env.OMEGA_STORE_KEY;
  const prevHome = process.env.OMEGA_HOME;
  const prevCwd = process.cwd();
  try {
    delete process.env.OMEGA_STORE_KEY;
    delete process.env.OMEGA_HOME;
    process.chdir(dir);

    const first = ensureStoreKey();
    const keyPath = path.join(dir, '.backtrack', 'omega-store.key');
    assert.equal(fs.existsSync(keyPath), true);
    const onDisk = fs.readFileSync(keyPath, 'utf-8');
    assert.equal(onDisk, first);

    delete process.env.OMEGA_STORE_KEY;
    const second = ensureStoreKey();
    assert.equal(second, first);
    assert.equal(fs.readFileSync(keyPath, 'utf-8'), first);

    const st = fs.statSync(keyPath);
    // On Windows mode bits are not fully POSIX-compatible; just ensure file exists and is readable.
    assert.equal(st.isFile(), true);
  } finally {
    process.chdir(prevCwd);
    if (prevKey === undefined) {
      delete process.env.OMEGA_STORE_KEY;
    } else {
      process.env.OMEGA_STORE_KEY = prevKey;
    }
    if (prevHome === undefined) {
      delete process.env.OMEGA_HOME;
    } else {
      process.env.OMEGA_HOME = prevHome;
    }
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('ensureStoreKey keeps explicit OMEGA_STORE_KEY env value and does not write key file', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'backtrack-storekey-env-'));
  const prevKey = process.env.OMEGA_STORE_KEY;
  const prevHome = process.env.OMEGA_HOME;
  const prevCwd = process.cwd();
  try {
    process.env.OMEGA_STORE_KEY = 'my-explicit-key';
    delete process.env.OMEGA_HOME;
    process.chdir(dir);

    const key = ensureStoreKey();
    assert.equal(key, 'my-explicit-key');
    assert.equal(process.env.OMEGA_STORE_KEY, 'my-explicit-key');
    assert.equal(fs.existsSync(path.join(dir, '.backtrack', 'omega-store.key')), false);
  } finally {
    process.chdir(prevCwd);
    if (prevKey === undefined) {
      delete process.env.OMEGA_STORE_KEY;
    } else {
      process.env.OMEGA_STORE_KEY = prevKey;
    }
    if (prevHome === undefined) {
      delete process.env.OMEGA_HOME;
    } else {
      process.env.OMEGA_HOME = prevHome;
    }
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('modelArgs returns provider profile and model from current rotation entry', () => {
  const rotation = new ModelRotation([{ profile: 'nvidia', model: 'poolside/laguna-xs-2.1' }]);
  assert.deepEqual(modelArgs(rotation), ['--build-provider-profile', 'nvidia', '--build-base-model', 'poolside/laguna-xs-2.1']);
});

test('runTirionOnce returns model on the result object when rotation is provided', async () => {
  const { runTirionOnce } = await import('./tirion.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'backtrack-tirion-run-'));
  const fakeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'backtrack-tirion-fake-'));
  const prevBin = process.env.TIRION_BIN;
  const prevKey = process.env.OMEGA_STORE_KEY;
  try {
    fs.mkdirSync(path.join(dir, 'src'), { recursive: true });
    fs.writeFileSync(
      path.join(dir, 'src', 'target.ts'),
      [
        'export function check(input: string): boolean {',
        '  const re = /(a+)+$/;',
        '  return re.test(input);',
        '}',
        '',
      ].join('\n'),
      'utf-8',
    );
    const { spawnSync } = await import('node:child_process');
    spawnSync(resolveBin('git'), ['init'], { cwd: dir, encoding: 'utf-8' });
    spawnSync(resolveBin('git'), ['config', 'user.email', 'test@example.com'], { cwd: dir, encoding: 'utf-8' });
    spawnSync(resolveBin('git'), ['config', 'user.name', 'Test'], { cwd: dir, encoding: 'utf-8' });
    spawnSync(resolveBin('git'), ['add', '.'], { cwd: dir, encoding: 'utf-8' });
    spawnSync(resolveBin('git'), ['commit', '-m', 'init'], { cwd: dir, encoding: 'utf-8' });

    const fake = path.join(fakeDir, 'fake-tirion.js');
    fs.writeFileSync(
      fake,
      [
        "const fs = require('fs');",
        "const path = require('path');",
        "const args = process.argv.slice(2);",
        "const cdIdx = args.indexOf('--cd');",
        "const cwd = cdIdx >= 0 ? args[cdIdx + 1] : process.cwd();",
        "const target = path.join(cwd, 'src', 'target.ts');",
        "const content = fs.readFileSync(target, 'utf-8');",
        "fs.writeFileSync(target, content.replace('/(a+)+$/', '/(a+)$/'), 'utf-8');",
        "console.log(JSON.stringify({ final_text: 'fixed', outcome: 'ok', session_id: 'sess_model_1' }));",
        "process.exit(0);",
      ].join('\n') + '\n',
      'utf-8',
    );
    process.env.TIRION_BIN = fake;
    process.env.OMEGA_STORE_KEY = 'test-key';

    const rotation = new ModelRotation([{ profile: 'p1', model: 'm1' }]);
    const out = await runTirionOnce({
      caseRecord: {
        id: 'abc123def456',
        repo: 'owner/repo',
        file: 'src/target.ts',
        line: 2,
        pattern: '(a+)+$',
        flags: '',
        source: 'scan',
      },
      worktree: dir,
      attackPreview: 'aaa',
      attackLength: 3,
      growth: [],
      memoryHints: [],
      caseDir: path.join(dir, '.backtrack', 'cases', 'abc123def456', 'attempt-1'),
      rotation,
    });

    assert.equal(out.result.model, 'p1/m1');
  } finally {
    if (prevBin === undefined) {
      delete process.env.TIRION_BIN;
    } else {
      process.env.TIRION_BIN = prevBin;
    }
    if (prevKey === undefined) {
      delete process.env.OMEGA_STORE_KEY;
    } else {
      process.env.OMEGA_STORE_KEY = prevKey;
    }
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(fakeDir, { recursive: true, force: true });
  }
});
