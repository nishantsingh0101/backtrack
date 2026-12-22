import fs from 'node:fs';
import path from 'node:path';

export function writeNightLog(nightDir: string, message: string): void {
  fs.mkdirSync(nightDir, { recursive: true });
  const timestamp = new Date().toISOString();
  const line = `${timestamp} ${message}\n`;
  fs.appendFileSync(path.join(nightDir, 'night.log'), line, 'utf-8');
}

export function writeEventJsonl(nightDir: string, event: Record<string, unknown>): void {
  fs.mkdirSync(nightDir, { recursive: true });
  const line = JSON.stringify({ timestamp: new Date().toISOString(), ...event }) + '\n';
  fs.appendFileSync(path.join(nightDir, 'events.jsonl'), line, 'utf-8');
}
