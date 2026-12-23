import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { isNetworkError, isTransientError, withNetworkRetry, NetworkRetryDeadlineError } from './retry.js';

test('isNetworkError detects common network codes and messages', () => {
  assert.strictEqual(isNetworkError(new Error('getaddrinfo ENOTFOUND api.github.com')), true);
  assert.strictEqual(isNetworkError(Object.assign(new Error('connect failed'), { code: 'ECONNRESET' })), true);
  assert.strictEqual(isNetworkError(Object.assign(new Error('timed out'), { code: 'ETIMEDOUT' })), true);
  assert.strictEqual(isNetworkError(Object.assign(new Error('dns'), { code: 'EAI_AGAIN' })), true);
  assert.strictEqual(isNetworkError(new Error('fetch failed')), true);
  assert.strictEqual(isNetworkError(new Error('SonarQube API error 502 Bad Gateway: oops')), true);
  assert.strictEqual(isNetworkError(new Error('provider 503 unavailable')), true);
  assert.strictEqual(isNetworkError(new Error('HTTP 500 internal')), true);
  assert.strictEqual(isNetworkError(new Error('some other error')), false);
  assert.strictEqual(isNetworkError(new Error('regex syntax error')), false);
});

test('isTransientError includes network errors and timeouts/provider 5xx', () => {
  assert.strictEqual(isTransientError(new Error('ETIMEDOUT')), true);
  assert.strictEqual(isTransientError(new Error('timeout after 900000ms')), true);
  assert.strictEqual(isTransientError(new Error('provider 502 bad gateway')), true);
  assert.strictEqual(isTransientError(new Error('fatal: not a git repo')), false);
});

test('withNetworkRetry retries network errors then succeeds', async () => {
  let calls = 0;
  const sleeps: number[] = [];
  const waits: Array<{ attempt: number; waitMs: number }> = [];
  let backCount = 0;
  const result = await withNetworkRetry(async () => {
    calls++;
    if (calls < 3) throw Object.assign(new Error('fetch failed'), { code: 'ECONNRESET' });
    return 'ok';
  }, {
    sleep: async (ms) => { sleeps.push(ms); },
    backoffsMs: [30_000, 60_000, 120_000, 300_000],
    onWait: (attempt, waitMs) => { waits.push({ attempt, waitMs }); },
    onBack: () => { backCount++; },
  });
  assert.strictEqual(result, 'ok');
  assert.strictEqual(calls, 3);
  assert.deepStrictEqual(sleeps, [30_000, 60_000]);
  assert.deepStrictEqual(waits, [{ attempt: 1, waitMs: 30_000 }, { attempt: 2, waitMs: 60_000 }]);
  assert.strictEqual(backCount, 1);
});

test('withNetworkRetry does not retry non-network errors', async () => {
  let calls = 0;
  await assert.rejects(() => withNetworkRetry(async () => {
    calls++;
    throw new Error('permission denied');
  }, { sleep: async () => { throw new Error('should not sleep'); } }), /permission denied/);
  assert.strictEqual(calls, 1);
});

test('withNetworkRetry stops at deadline and throws NetworkRetryDeadlineError', async () => {
  let nowMs = 1_000;
  const sleeps: number[] = [];
  await assert.rejects(() => withNetworkRetry(async () => {
    throw Object.assign(new Error('getaddrinfo EAI_AGAIN'), { code: 'EAI_AGAIN' });
  }, {
    now: () => nowMs,
    deadline: new Date(1_000 + 50_000),
    backoffsMs: [30_000, 60_000, 120_000, 300_000],
    sleep: async (ms) => { sleeps.push(ms); nowMs += ms; },
  }), (err: unknown) => {
    assert.ok(err instanceof NetworkRetryDeadlineError);
    return true;
  });
  // first wait 30s (now 1000 -> sleeps 30s to 31000), second wait would be 60s but remaining is 20s, so waits 20s then sees deadline passed
  assert.ok(sleeps.length >= 1);
  assert.strictEqual(sleeps[0], 30_000);
  // should not loop forever
  assert.ok(sleeps.reduce((a, b) => a + b, 0) <= 60_000);
});

test('withNetworkRetry logs NETWORK_WAIT and NETWORK_BACK to nightDir', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'backtrack-retry-'));
  try {
    let calls = 0;
    await withNetworkRetry(async () => {
      calls++;
      if (calls === 1) throw new Error('fetch failed');
      return 'ok';
    }, {
      nightDir: tmp,
      sleep: async () => {},
      backoffsMs: [30_000],
    });
    const log = fs.readFileSync(path.join(tmp, 'night.log'), 'utf8');
    assert.match(log, /NETWORK_WAIT attempt=1 wait=30/);
    assert.match(log, /NETWORK_BACK attempt=1/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('withNetworkRetry uses 5 min after 120s backoff', async () => {
  let calls = 0;
  const sleeps: number[] = [];
  await assert.rejects(() => withNetworkRetry(async () => {
    calls++;
    throw new Error('fetch failed');
  }, {
    now: () => 0,
    deadline: new Date(1_000_000),
    backoffsMs: [30_000, 60_000, 120_000, 300_000],
    sleep: async (ms) => {
      sleeps.push(ms);
      if (sleeps.length >= 5) throw new Error('stop-test');
    },
  }), /stop-test/);
  assert.deepStrictEqual(sleeps.slice(0, 5), [30_000, 60_000, 120_000, 300_000, 300_000]);
});
