import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { writeNightLog, writeEventJsonl } from './log.js';
import { verifyLogFile } from './verify-log.js';
import crypto from 'node:crypto';

const ZERO_HASH = '0000000000000000000000000000000000000000000000000000000000000000';

/** Helper to compute expected hash for testing */
function computeExpectedHash(prevHash: string, event: object): string {
  const eventJson = JSON.stringify(event);
  const data = prevHash + '\n' + eventJson;
  return crypto.createHash('sha256').update(data).digest('hex');
}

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

test('writeEventJsonl adds hash chain with seq and hash fields', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'backtrack-log-'));
  try {
    // Write first event
    writeEventJsonl(tmp, { event: 'TEST1', data: 'first' });

    let content = fs.readFileSync(path.join(tmp, 'events.jsonl'), 'utf-8');
    let lines = content.trim().split('\n');
    assert.strictEqual(lines.length, 1);

    let parsed = JSON.parse(lines[0]);
    assert.strictEqual(parsed.seq, 1);
    assert.strictEqual(parsed.prev, ZERO_HASH);
    assert.ok(parsed.hash);
    assert.strictEqual(parsed.hash.length, 64);
    assert.strictEqual(parsed.event, 'TEST1');

    // Write second event
    writeEventJsonl(tmp, { event: 'TEST2', data: 'second' });

    content = fs.readFileSync(path.join(tmp, 'events.jsonl'), 'utf-8');
    lines = content.trim().split('\n');
    assert.strictEqual(lines.length, 2);

    let parsed1 = JSON.parse(lines[0]);
    let parsed2 = JSON.parse(lines[1]);

    assert.strictEqual(parsed1.seq, 1);
    assert.strictEqual(parsed1.prev, ZERO_HASH);
    assert.strictEqual(parsed1.hash, parsed2.prev, 'second event should have first event hash as prev');
    assert.strictEqual(parsed2.seq, 2);
    assert.strictEqual(parsed2.event, 'TEST2');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('verify-log: write 5 events, verify OK', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'backtrack-log-'));
  try {
    for (let i = 0; i < 5; i++) {
      writeEventJsonl(tmp, { event: `EVENT_${i}`, data: `value_${i}` });
    }

    const result = verifyLogFile(path.join(tmp, 'events.jsonl'));
    assert.strictEqual(result.status, 'ok');
    assert.strictEqual(result.lines, 5);
    assert.strictEqual(result.chainedLines, 5);
    assert.strictEqual(result.unchainedLines, 0);
    assert.ok(result.firstTime);
    assert.ok(result.lastTime);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('verify-log: edit one character in line 3, verify reports BROKEN at line 3', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'backtrack-log-'));
  try {
    for (let i = 0; i < 5; i++) {
      writeEventJsonl(tmp, { event: `EVENT_${i}`, data: `value_${i}` });
    }

    // Read and modify line 3 (index 2)
    let content = fs.readFileSync(path.join(tmp, 'events.jsonl'), 'utf-8');
    let lines = content.trim().split('\n');
    
    const parsed = JSON.parse(lines[2]);
    parsed.data = 'TAMPERED';
    lines[2] = JSON.stringify(parsed);
    
    fs.writeFileSync(path.join(tmp, 'events.jsonl'), lines.join('\n') + '\n', 'utf-8');

    const result = verifyLogFile(path.join(tmp, 'events.jsonl'));
    assert.strictEqual(result.status, 'broken');
    assert.strictEqual(result.errorLine, 3);
    assert.strictEqual(result.errorReason, 'hash mismatch');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('verify-log: delete line 2, verify reports BROKEN (prev or seq)', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'backtrack-log-'));
  try {
    for (let i = 0; i < 5; i++) {
      writeEventJsonl(tmp, { event: `EVENT_${i}`, data: `value_${i}` });
    }

    // Delete line 2 (index 1)
    let content = fs.readFileSync(path.join(tmp, 'events.jsonl'), 'utf-8');
    let lines = content.trim().split('\n');
    lines.splice(1, 1); // Remove line 2
    
    fs.writeFileSync(path.join(tmp, 'events.jsonl'), lines.join('\n') + '\n', 'utf-8');

    const result = verifyLogFile(path.join(tmp, 'events.jsonl'));
    assert.strictEqual(result.status, 'broken');
    // Line 2 should fail because seq jumps from 1 to 3 (line 2 was deleted)
    assert.strictEqual(result.errorLine, 2);
    assert.ok(result.errorReason?.includes('seq gap'));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('verify-log: file with 3 old unchained lines then new events verifies OK and reports 3 not chained', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'backtrack-log-'));
  try {
    // Write 3 old-style lines (no hash)
    fs.writeFileSync(
      path.join(tmp, 'events.jsonl'),
      '{"timestamp":"2026-01-01T00:00:00.000Z","event":"OLD1"}\n' +
      '{"timestamp":"2026-01-01T00:01:00.000Z","event":"OLD2"}\n' +
      '{"timestamp":"2026-01-01T00:02:00.000Z","event":"OLD3"}\n',
      'utf-8'
    );

    // Now write new events - should auto-insert CHAIN_START
    writeEventJsonl(tmp, { event: 'NEW1', data: 'new' });

    const result = verifyLogFile(path.join(tmp, 'events.jsonl'));
    assert.strictEqual(result.status, 'ok');
    assert.strictEqual(result.lines, 5, 'Should have 5 lines (3 old + CHAIN_START + 1 new)');
    assert.strictEqual(result.unchainedLines, 3, 'Should report 3 unchained lines');
    assert.ok(result.firstTime);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('verify-log: reading the previous hash only reads the tail (test with a 2 MB file of old lines plus a new write: still correct)', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'backtrack-log-'));
  try {
    // Create a ~2MB file with 100,000 old-format lines
    const lines: string[] = [];
    for (let i = 0; i < 100000; i++) {
      lines.push(`{"timestamp":"2026-01-01T00:00:00.000Z","event":"OLD_${i}"}\n`);
    }
    fs.writeFileSync(path.join(tmp, 'events.jsonl'), lines.join(''), 'utf-8');

    // Now write a new event - should still work correctly
    writeEventJsonl(tmp, { event: 'NEW_EVENT', data: 'attempts_tail_read' });

    // Verify the chain
    const result = verifyLogFile(path.join(tmp, 'events.jsonl'));
    assert.strictEqual(result.status, 'ok');
    assert.strictEqual(result.lines, 100002);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('verify-log: empty file returns OK with 0 lines', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'backtrack-log-'));
  try {
    const filePath = path.join(tmp, 'events.jsonl');
    
    const result = verifyLogFile(filePath);
    assert.strictEqual(result.status, 'ok');
    assert.strictEqual(result.lines, 0);
    assert.strictEqual(result.chainedLines, 0);
    assert.strictEqual(result.unchainedLines, 0);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('verify-log: unparsable line reported as BROKEN', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'backtrack-log-'));
  try {
    // Write valid events first
    writeEventJsonl(tmp, { event: 'VALID1' });
    
    // Write invalid line
    fs.appendFileSync(path.join(tmp, 'events.jsonl'), 'not valid json\n', 'utf-8');
    
    // Write another valid event
    writeEventJsonl(tmp, { event: 'VALID2' });

    const result = verifyLogFile(path.join(tmp, 'events.jsonl'));
    assert.strictEqual(result.status, 'broken');
    assert.strictEqual(result.errorLine, 2);
    assert.strictEqual(result.errorReason, 'unparsable line');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});