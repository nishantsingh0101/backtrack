import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const ZERO_HASH = '0000000000000000000000000000000000000000000000000000000000000000';

/** Check if a string is a valid 64-char hex SHA-256 hash */
function isHash(str: string): boolean {
  return /^[0-9a-fA-F]{64}$/.test(str);
}

/** Result of verifying a single file */
export interface VerifyResult {
  status: 'ok' | 'broken';
  lines: number;
  chainedLines: number;
  unchainedLines: number;
  firstTime?: string;
  lastTime?: string;
  errorLine?: number;
  errorReason?: string;
}

/** Compute the event JSON for hashing, excluding chain fields */
function buildEventJson(parsed: Record<string, unknown>): string {
  // CHAIN_START has different property order in writeEventJsonl
  if (parsed.event === 'CHAIN_START') {
    return JSON.stringify({
      event: 'CHAIN_START',
      seq: parsed.seq,
      prev: parsed.prev,
      timestamp: parsed.timestamp
    });
  }
  return JSON.stringify({
    timestamp: parsed.timestamp,
    ...Object.fromEntries(
      Object.entries(parsed).filter(([k]) => k !== 'hash' && k !== 'seq' && k !== 'prev')
    )
  });
}

/** Check if a line is a valid hashed event (with hash field) */
function isHashedEvent(line: string): boolean {
  try {
    const parsed = JSON.parse(line);
    return isHash(parsed.hash);
  } catch {
    return false;
  }
}

/** Verify an events.jsonl file's hash chain */
export function verifyLogFile(filePath: string): VerifyResult {
  if (!fs.existsSync(filePath)) {
    return { status: 'ok', lines: 0, chainedLines: 0, unchainedLines: 0 };
  }

  const content = fs.readFileSync(filePath, 'utf-8');
  const rawLines = content.split(/\r?\n/).filter(l => l.trim());

  if (rawLines.length === 0) {
    return { status: 'ok', lines: 0, chainedLines: 0, unchainedLines: 0 };
  }

  // Extract timestamps
  let firstTime: string | undefined;
  let lastTime: string | undefined;
  for (const line of rawLines) {
    try {
      const parsed = JSON.parse(line);
      if (parsed.timestamp) {
        if (!firstTime) firstTime = parsed.timestamp;
        lastTime = parsed.timestamp;
      }
    } catch {
      // ignore
    }
  }

  // First, check for any unparsable lines in the entire file
  // An unparsable line breaks the chain verification
  let firstUnparsableIdx = -1;
  for (let i = 0; i < rawLines.length; i++) {
    try {
      JSON.parse(rawLines[i]);
    } catch {
      firstUnparsableIdx = i;
      break;
    }
  }

  // Count lines before chain and find chain start
  let unchainedCount = 0;
  let chainStartIdx = -1;

  for (let i = 0; i < rawLines.length; i++) {
    const line = rawLines[i];
    try {
      const parsed = JSON.parse(line);
      if (parsed.event === 'CHAIN_START') {
        chainStartIdx = i;
        break;
      }
      unchainedCount++;
    } catch {
      unchainedCount++;
    }
  }

  // Check if there are any hashed lines
  const hasAnyHash = rawLines.some(isHashedEvent);

  // If no hashed lines at all, all lines are unchained
  if (!hasAnyHash && rawLines.length > 0) {
    return {
      status: 'ok',
      lines: rawLines.length,
      chainedLines: 0,
      unchainedLines: rawLines.length,
      firstTime,
      lastTime
    };
  }

  // If we find unparsable lines in hashed content, fail immediately
  if (firstUnparsableIdx >= 0 && chainStartIdx >= 0 && firstUnparsableIdx < rawLines.length - unchainedCount) {
    // Unparsable line found before end of chained content
    return {
      status: 'broken',
      lines: rawLines.length,
      chainedLines: 0,
      unchainedLines: 0,
      firstTime,
      lastTime,
      errorLine: firstUnparsableIdx + 1,
      errorReason: 'unparsable line'
    };
  }

  // If we have hashed lines but no CHAIN_START, first hashed line is the implicit chain start
  if (chainStartIdx === -1 && hasAnyHash) {
    // Find first hashed line
    for (let i = 0; i < rawLines.length; i++) {
      if (isHashedEvent(rawLines[i])) {
        chainStartIdx = i;
        unchainedCount = i; // lines before this one are unchained
        break;
      }
    }
  }

  // Now verify the chain starting from chainStartIdx
  let prevHash = ZERO_HASH;
  let expectedSeq = 1;
  let chainedCount = 0;
  let chainBrokenAt: number | undefined;
  let chainReason: string | undefined;

  for (let i = chainStartIdx; i < rawLines.length; i++) {
    const line = rawLines[i];
    try {
      const parsed = JSON.parse(line);

      // Check for CHAIN_START
      if (i === chainStartIdx && parsed.event === 'CHAIN_START') {
        if (parsed.prev !== ZERO_HASH) {
          chainBrokenAt = i + 1;
          chainReason = 'CHAIN_START prev mismatch (should be zero)';
          break;
        }
        if (parsed.seq !== 1) {
          chainBrokenAt = i + 1;
          chainReason = 'CHAIN_START seq should be 1';
          break;
        }
        // Verify CHAIN_START hash - it's computed as hash of the CHAIN_START event
        const chainStartEventJson = buildEventJson(parsed);
        const computedHash = crypto.createHash('sha256').update(ZERO_HASH + '\n' + chainStartEventJson).digest('hex');
        if (parsed.hash !== computedHash) {
          chainBrokenAt = i + 1;
          chainReason = 'CHAIN_START hash mismatch';
          break;
        }
        chainedCount++;
        prevHash = parsed.hash;
        expectedSeq = 2;
        continue;
      }

      // This might be an implicit chain start (first event in a new chain without CHAIN_START)
      if (i === chainStartIdx) {
        if (parsed.seq !== 1 || parsed.prev !== ZERO_HASH) {
          chainBrokenAt = i + 1;
          chainReason = 'invalid implicit chain start (seq must be 1, prev must be zero hash)';
          break;
        }
        if (!isHash(parsed.hash)) {
          chainBrokenAt = i + 1;
          chainReason = 'invalid hash in implicit chain start';
          break;
        }
        const computedHash = crypto.createHash('sha256').update(ZERO_HASH + '\n' + buildEventJson(parsed)).digest('hex');
        if (parsed.hash !== computedHash) {
          chainBrokenAt = i + 1;
          chainReason = 'implicit chain start hash mismatch';
          break;
        }
        chainedCount++;
        prevHash = parsed.hash;
        expectedSeq = 2;
        continue;
      }

      // Verify seq
      if (parsed.seq !== expectedSeq) {
        chainBrokenAt = i + 1;
        chainReason = `seq gap (expected ${expectedSeq}, got ${parsed.seq})`;
        break;
      }

      // Verify prev
      if (parsed.prev !== prevHash) {
        chainBrokenAt = i + 1;
        chainReason = 'prev mismatch';
        break;
      }

      // Verify hash
      const eventJson = buildEventJson(parsed);
      const computedHash = crypto.createHash('sha256').update(prevHash + '\n' + eventJson).digest('hex');
      if (parsed.hash !== computedHash) {
        chainBrokenAt = i + 1;
        chainReason = 'hash mismatch';
        break;
      }

      chainedCount++;
      prevHash = parsed.hash;
      expectedSeq++;
    } catch (e) {
      chainBrokenAt = i + 1;
      chainReason = `unparsable line: ${e instanceof Error ? e.message : 'unknown'}`;
      break;
    }
  }

  if (chainBrokenAt !== undefined) {
    return {
      status: 'broken',
      lines: rawLines.length,
      chainedLines: chainedCount,
      unchainedLines: unchainedCount,
      firstTime,
      lastTime,
      errorLine: chainBrokenAt,
      errorReason: chainReason
    };
  }

  return {
    status: 'ok',
    lines: rawLines.length,
    chainedLines: chainedCount,
    unchainedLines: unchainedCount,
    firstTime,
    lastTime
  };
}

/** Get the last line of a file efficiently (only reads tail) */
export function getLastLine(filePath: string): string | null {
  try {
    const stats = fs.statSync(filePath);
    if (stats.size === 0) return null;
    
    const tailSize = Math.min(8192, stats.size);
    const fd = fs.openSync(filePath, 'r');
    const buffer = Buffer.alloc(tailSize);
    fs.readSync(fd, buffer, 0, tailSize, stats.size - tailSize);
    fs.closeSync(fd);
    
    const content = buffer.toString('utf-8');
    const lines = content.split(/\r?\n/);
    for (let i = lines.length - 1; i >= 0; i--) {
      if (lines[i].trim()) return lines[i] + '\n';
    }
    return null;
  } catch {
    return null;
  }
}