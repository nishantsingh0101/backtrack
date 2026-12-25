import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { extractChangedFilesFromText, readRegexFromFile, modelArgs } from './tirion.js';
import { ModelRotation } from './models.js';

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

test('modelArgs returns provider profile and model from current rotation entry', () => {
  const rotation = new ModelRotation([{ profile: 'nvidia', model: 'poolside/laguna-xs-2.1' }]);
  assert.deepEqual(modelArgs(rotation), ['--build-provider-profile', 'nvidia', '--build-base-model', 'poolside/laguna-xs-2.1']);
});
