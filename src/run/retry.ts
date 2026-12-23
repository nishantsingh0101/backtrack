import { writeNightLog } from './log.js';

export type RetryOptions = {
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  deadline?: Date | null;
  onWait?: (attempt: number, waitMs: number, err: unknown) => void;
  onBack?: (attempt: number) => void;
  backoffsMs?: number[];
  nightDir?: string;
};

const DEFAULT_BACKOFFS_MS = [30_000, 60_000, 120_000, 300_000];

function messageOf(err: unknown): string {
  if (err instanceof Error) return `${err.name}: ${err.message}`;
  return String(err);
}

function codeOf(err: unknown): string {
  if (err && typeof err === 'object') {
    const anyErr = err as { code?: unknown; errno?: unknown; cause?: unknown };
    const parts: string[] = [];
    if (typeof anyErr.code === 'string') parts.push(anyErr.code);
    if (typeof anyErr.errno === 'string') parts.push(anyErr.errno);
    if (anyErr.cause && typeof anyErr.cause === 'object') {
      const cause = anyErr.cause as { code?: unknown; errno?: unknown };
      if (typeof cause.code === 'string') parts.push(cause.code);
      if (typeof cause.errno === 'string') parts.push(cause.errno);
    }
    return parts.join(' ');
  }
  return '';
}

export function isNetworkError(err: unknown): boolean {
  const msg = messageOf(err);
  const code = codeOf(err);
  const hay = `${msg} ${code}`.toLowerCase();
  const patterns = [
    'enotfound',
    'econnreset',
    'etimedout',
    'eai_again',
    'getaddrinfo',
    'fetch failed',
    'network',
    'socket hang up',
    'econnrefused',
  ];
  if (patterns.some((p) => hay.includes(p))) return true;
  // HTTP 5xx / provider 502/503
  if (/\b5\d\d\b/.test(msg)) return true;
  if (/\b502\b/.test(msg) || /\b503\b/.test(msg)) return true;
  // SonarClient throws "SonarQube API error 502 ..."
  if (/api error\s+5\d\d/i.test(msg)) return true;
  return false;
}

export function isTransientError(err: unknown): boolean {
  if (isNetworkError(err)) return true;
  const msg = messageOf(err).toLowerCase();
  if (msg.includes('timeout') || msg.includes('timed out')) return true;
  if (msg.includes('provider 502') || msg.includes('provider 503')) return true;
  if (msg.includes('econnaborted')) return true;
  return false;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class NetworkRetryDeadlineError extends Error {
  constructor(message: string, public causeError?: unknown) {
    super(message);
    this.name = 'NetworkRetryDeadlineError';
  }
}

export async function withNetworkRetry<T>(fn: () => Promise<T> | T, opts: RetryOptions = {}): Promise<T> {
  const sleep = opts.sleep ?? defaultSleep;
  const now = opts.now ?? (() => Date.now());
  const backoffs = opts.backoffsMs && opts.backoffsMs.length > 0 ? opts.backoffsMs : DEFAULT_BACKOFFS_MS;
  let attempt = 0;

  for (;;) {
    try {
      const result = await fn();
      if (attempt > 0) {
        if (opts.onBack) opts.onBack(attempt);
        if (opts.nightDir) writeNightLog(opts.nightDir, `NETWORK_BACK attempt=${attempt}`);
      }
      return result;
    } catch (err) {
      if (!isNetworkError(err)) throw err;
      attempt++;
      const backoff = backoffs[Math.min(attempt - 1, backoffs.length - 1)];
      const deadlineMs = opts.deadline ? opts.deadline.getTime() : null;
      const nowMs = now();
      if (deadlineMs !== null && nowMs >= deadlineMs) {
        throw new NetworkRetryDeadlineError(`Network error after deadline: ${messageOf(err)}`, err);
      }
      let waitMs = backoff;
      if (deadlineMs !== null) {
        const remaining = Math.max(0, deadlineMs - nowMs);
        if (remaining <= 0) {
          throw new NetworkRetryDeadlineError(`Network error after deadline: ${messageOf(err)}`, err);
        }
        waitMs = Math.min(waitMs, remaining);
      }
      if (opts.onWait) opts.onWait(attempt, waitMs, err);
      if (opts.nightDir) writeNightLog(opts.nightDir, `NETWORK_WAIT attempt=${attempt} wait=${Math.round(waitMs / 1000)}`);
      await sleep(waitMs);
      // After sleeping, if deadline passed, loop will try once more? Better check.
      if (deadlineMs !== null && now() >= deadlineMs) {
        // One more attempt is pointless if deadline passed, but give a final try only if we didn't sleep past meaningfully.
        // The spec says "until the network returns or the deadline passes" - stop cleanly at deadline.
        throw new NetworkRetryDeadlineError(`Network error after deadline: ${messageOf(err)}`, err);
      }
    }
  }
}
