import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { readRegexFromFile } from './tirion.js';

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
