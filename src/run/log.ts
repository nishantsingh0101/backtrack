import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

/** Zero hash for the first line in the chain */
const ZERO_HASH = '0000000000000000000000000000000000000000000000000000000000000000';

/** Check if a string is a valid 64-char hex SHA-256 hash */
function isHash(str: string): boolean {
  return /^[0-9a-fA-F]{64}$/.test(str);
}

/** Read the last line of a file efficiently (only reads tail) */
function readLastLine(filePath: string): string | null {
  try {
    const stats = fs.statSync(filePath);
    if (stats.size === 0) return null;
    
    // Read the last 4KB (should be enough for a few lines even with long JSON)
    const tailSize = Math.min(4096, stats.size);
    const fd = fs.openSync(filePath, 'r');
    const buffer = Buffer.alloc(tailSize);
    fs.readSync(fd, buffer, 0, tailSize, stats.size - tailSize);
    fs.closeSync(fd);
    
    const content = buffer.toString('utf-8');
    const lines = content.split(/\r?\n/);
    // Return last non-empty line
    for (let i = lines.length - 1; i >= 0; i--) {
      if (lines[i].trim()) return lines[i] + '\n';
    }
    return null;
  } catch {
    return null;
  }
}

/** Compute SHA-256 hash of prevHash + newline + JSON without hash field */
function computeHash(prevHash: string, eventJson: string): string {
  const data = prevHash + '\n' + eventJson;
  return crypto.createHash('sha256').update(data).digest('hex');
}

/** Get the sequence number to continue from (last line's seq + 1, or 1) */
function getNextSeq(filePath: string): number {
  const lastLine = readLastLine(filePath);
  if (!lastLine) return 1;
  try {
    const parsed = JSON.parse(lastLine.trim());
    if (typeof parsed.seq === 'number') {
      return parsed.seq + 1;
    }
  } catch {
    // Not JSON or missing seq
  }
  return 1;
}

export function writeNightLog(nightDir: string, message: string): void {
  fs.mkdirSync(nightDir, { recursive: true });
  const timestamp = new Date().toISOString();
  const line = `${timestamp} ${message}\n`;
  fs.appendFileSync(path.join(nightDir, 'night.log'), line, 'utf-8');
}

export function writeEventJsonl(nightDir: string, event: Record<string, unknown>): void {
  fs.mkdirSync(nightDir, { recursive: true });
  const filePath = path.join(nightDir, 'events.jsonl');
  
  // Get the previous hash and sequence number
  let prevHash = ZERO_HASH;
  let seq = 1;
  
  const lastLine = readLastLine(filePath);
  if (lastLine) {
    try {
      const parsed = JSON.parse(lastLine.trim());
      if (parsed.hash && isHash(parsed.hash)) {
        prevHash = parsed.hash;
        seq = parsed.seq + 1;
      } else {
        // Old-style line without hash or invalid chain - chain starts here
        prevHash = ZERO_HASH;
        seq = getNextSeq(filePath);
        // Write CHAIN_START first
        const startTimestamp = new Date().toISOString();
        const startEventObj = { event: 'CHAIN_START', seq, prev: ZERO_HASH, timestamp: startTimestamp };
        const startEvent = {
          ...startEventObj,
          hash: computeHash(ZERO_HASH, JSON.stringify(startEventObj)),
          prev: ZERO_HASH
        };
        fs.appendFileSync(filePath, JSON.stringify(startEvent) + '\n', 'utf-8');
        prevHash = startEvent.hash;
        seq++;
      }
    } catch {
      // Not valid JSON or missing fields - chain starts here
      prevHash = ZERO_HASH;
      seq = getNextSeq(filePath);
      const startTimestamp = new Date().toISOString();
      const startEventObj = { event: 'CHAIN_START', seq, prev: ZERO_HASH, timestamp: startTimestamp };
      const startEvent = {
        ...startEventObj,
        hash: computeHash(ZERO_HASH, JSON.stringify(startEventObj)),
        prev: ZERO_HASH
      };
      fs.appendFileSync(filePath, JSON.stringify(startEvent) + '\n', 'utf-8');
      prevHash = startEvent.hash;
      seq++;
    }
  }
  
  // Build the event JSON (without hash field) to hash
  const eventObj = { timestamp: new Date().toISOString(), ...event };
  const eventJson = JSON.stringify(eventObj);
  
  // Compute the hash
  const hash = computeHash(prevHash, eventJson);
  
  // Create the output line with hash chain fields
  const outputObj = { ...eventObj, seq, hash, prev: prevHash };
  const outputLine = JSON.stringify(outputObj) + '\n';
  
  fs.appendFileSync(filePath, outputLine, 'utf-8');
}
