import crypto from 'node:crypto';

export interface Case {
  id: string;
  repo: string;
  file: string;
  line: number;
  pattern: string;
  flags: string;
  sonarIssueKey?: string;
  sonarRule?: string;
  source: 'sonar' | 'scan';
}

export function caseId(repo: string, file: string, line: number, pattern: string, flags: string): string {
  const raw = `${repo}:${file}:${line}:${pattern}:${flags}`;
  return crypto.createHash('sha256').update(raw).digest('hex').substring(0, 12);
}
