import { test } from 'node:test';
import assert from 'node:assert';
import { caseId } from './model.js';

test('caseId generates 12-char hex string deterministically', () => {
  const id1 = caseId('owner/repo', 'src/foo.ts', 42, 'a+', 'i');
  const id2 = caseId('owner/repo', 'src/foo.ts', 42, 'a+', 'i');
  const id3 = caseId('owner/repo', 'src/foo.ts', 43, 'a+', 'i');

  assert.strictEqual(id1, id2);
  assert.strictEqual(typeof id1, 'string');
  assert.strictEqual(id1.length, 12);
  assert.notStrictEqual(id1, id3);
});

