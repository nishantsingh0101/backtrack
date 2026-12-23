import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { writeNightLog, writeEventJsonl } from './log.js';

test('writeNightLog and writeEventJsonl write correct formats', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'backtrack-log-'));
  try {
    writeNightLog(tmp, 'TEST_EVENT case=123');
    writeEventJsonl(tmp, { type: 'test', caseId: '123' });

    const logContent = fs.readFileSync(path.join(tmp, 'night.log'), 'utf-8');
    assert.match(logContent, /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}.\d{3}Z TEST_EVENT case=123/);

    const jsonlContent = fs.readFileSync(path.join(tmp, 'events.jsonl'), 'utf-8');
    const parsed = JSON.parse(jsonlContent.trim());
    assert.strictEqual(parsed.type, 'test');
    assert.strictEqual(parsed.caseId, '123');
    assert.ok(parsed.timestamp);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

