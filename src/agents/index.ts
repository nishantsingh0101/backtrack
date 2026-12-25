import fs from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import ts from 'typescript';
import { agent, tool } from '@future-agi/omega-core';
import type { Case } from '../cases/model.js';
import { caseId as makeCaseId } from '../cases/model.js';
import type { SonarClient } from '../sonar/client.js';
import { parseLiteral } from '../regex/parseLiteral.js';
import { resolveBin } from '../util/bin.js';
import { checkRegex } from '../regex/checkRegex.js';
import { timeAttack } from '../regex/timeAttack.js';
import { growthCurve, buildAttackString } from '../regex/growthCurve.js';
import { equivalenceIsolated } from '../regex/equivalence.js';

export interface Prosecution {
  [key: string]: unknown;
  confirmed: boolean;
  beforeMs: number | 'timeout';
  attack: string;
  attackLength: number;
  growth: { len: number; ms: number | 'timeout' }[];
  reachability: { label: 'user-input' | 'internal' | 'unknown'; reason: string };
}

export interface Witness {
  [key: string]: unknown;
  safe: boolean;
  attackFixed: boolean;
  afterMs: number | 'timeout';
  equivalence: { verdict: 'equivalent' | 'different' | 'unprovable'; examples: string[]; reason: string };
  testsPass: boolean | null;
  testsExitCode?: number | null;
  testsOutput?: string;
}

const DEFAULT_TIMEOUT_MS = 2000;
const DEFAULT_SLOW_MS = 100;
const DEFAULT_GROWTH_LENGTHS = [1000, 5000, 20000, 50000];
const FIXED_MS = 10;

function isTimeout(ms: number | 'timeout'): ms is 'timeout' {
  return ms === 'timeout';
}

function maxMs(values: Array<number | 'timeout'>): number | 'timeout' {
  if (values.some(isTimeout)) return 'timeout';
  let max = 0;
  for (const v of values) {
    if (typeof v === 'number' && v > max) max = v;
  }
  return max;
}

function asNumber(ms: number | 'timeout'): number {
  return ms === 'timeout' ? Number.POSITIVE_INFINITY : ms;
}

export function detectReachability(sourceText: string, patternLine?: number): { label: 'user-input' | 'internal' | 'unknown'; reason: string } {
  const lines = sourceText.split(/\r?\n/);
  const indicators: Array<{ re: RegExp; label: 'user-input' | 'internal' }> = [
    { re: /\breq\.|request\.|\bbody\b|\bquery\b|\bheaders\b|\bparams\b/, label: 'user-input' },
    { re: /\bprocess\.argv\b|\breadFile(?:Sync)?\b|\bstdin\b/, label: 'user-input' },
  ];

  // Prefer lines near the pattern line, then whole file.
  const start = patternLine && patternLine > 0 ? Math.max(0, patternLine - 20) : 0;
  const end = patternLine && patternLine > 0 ? Math.min(lines.length, patternLine + 20) : lines.length;
  const windows: Array<{ from: number; to: number; name: string }> = [
    { from: start, to: end, name: 'near' },
    { from: 0, to: lines.length, name: 'file' },
  ];

  for (const w of windows) {
    for (let i = w.from; i < w.to; i += 1) {
      const line = lines[i] ?? '';
      for (const ind of indicators) {
        if (ind.re.test(line)) {
          const match = line.match(ind.re);
          const token = match ? match[0] : 'input';
          return { label: 'user-input', reason: `line ${i + 1} matches ${token}: ${line.trim().slice(0, 160)}` };
        }
      }
    }
  }

  // If we saw the file but no indicator, call it internal (deterministic heuristic).
  if (sourceText.trim().length > 0) {
    return { label: 'internal', reason: 'no request/body/query/headers/params/argv/readFile/stdin reference found in scanned source' };
  }
  return { label: 'unknown', reason: 'source unavailable for reachability scan' };
}

async function readFileSafe(filePath: string): Promise<string | null> {
  try {
    return await fs.readFile(filePath, 'utf8');
  } catch {
    return null;
  }
}

function getTrackedFiles(localPath: string): Set<string> | null {
  try {
    const r = spawnSync(resolveBin('git'), ['ls-files', '-z'], {
      cwd: localPath,
      encoding: 'utf8',
    });
    if (r.error || r.status !== 0) {
      return null;
    }
    const out = typeof r.stdout === 'string' ? r.stdout : '';
    const tracked = new Set<string>();
    for (const entry of out.split('\0')) {
      if (entry.length === 0) continue;
      tracked.add(entry.replace(/\\/g, '/'));
    }
    return tracked;
  } catch {
    return null;
  }
}

function normalizeLocalPath(localPath: string, file: string): string {
  if (path.isAbsolute(file)) return file;
  return path.join(localPath, file);
}

function extractComponentPath(component: string): string {
  // Sonar components are often "projectKey:src/foo.ts". Keep the path part.
  const idx = component.indexOf(':');
  if (idx >= 0 && idx < component.length - 1) {
    return component.slice(idx + 1);
  }
  return component;
}

function lineFromMessage(message: string): number {
  // fallback: try to pick a line number if present
  const m = message.match(/\bline\s+(\d+)\b/i);
  if (m) return Number.parseInt(m[1], 10);
  return 1;
}

function extractRegexFromMessage(message: string): { pattern: string; flags: string } | null {
  // Try to find a /.../flags literal in the message.
  const m = message.match(/\/((?:\\.|[^\/\n])+)\/([dgimsuvy]*)/);
  if (!m) return null;
  return { pattern: m[1], flags: m[2] ?? '' };
}

type SonarTextRange = { startLine?: number; endLine?: number; startOffset?: number; endOffset?: number };

function scriptKindForPath(filePath: string): ts.ScriptKind {
  const ext = path.extname(filePath).toLowerCase();
  switch (ext) {
    case '.ts':
      return ts.ScriptKind.TS;
    case '.tsx':
      return ts.ScriptKind.TSX;
    case '.js':
    case '.mjs':
    case '.cjs':
      return ts.ScriptKind.JS;
    case '.jsx':
      return ts.ScriptKind.JSX;
    default:
      // Default to TS so generics/type syntax in .ts-like files parses.
      return ts.ScriptKind.TS;
  }
}

function getLineStartOffsets(text: string): number[] {
  const starts = [0];
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] === '\n') starts.push(i + 1);
  }
  return starts;
}

function rangeCovers(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  // Covers if the node span contains the target start position (per spec) or the full target span.
  return aStart <= bStart && aEnd >= bEnd;
}

function splitRegexLiteralToken(tokenText: string): { pattern: string; flags: string } | null {
  // tokenText is like /.../gimsuy. Split at the last unescaped '/'.
  if (!tokenText.startsWith('/')) return null;
  for (let i = tokenText.length - 1; i > 0; i -= 1) {
    if (tokenText[i] !== '/') continue;
    // Count preceding backslashes to see if this slash is escaped.
    let backslashes = 0;
    let k = i - 1;
    while (k >= 0 && tokenText[k] === '\\') {
      backslashes += 1;
      k -= 1;
    }
    if (backslashes % 2 === 1) continue;
    const pattern = tokenText.slice(1, i);
    const flags = tokenText.slice(i + 1);
    if (!/^[dgimsuvy]*$/.test(flags)) continue;
    return { pattern, flags };
  }
  return null;
}

function isRegExpCtorName(name: string): boolean {
  return name === 'RegExp';
}

type RegexNode = { start: number; end: number; pattern: string; flags: string; line: number };

function collectRegexNodes(sourceText: string, filePath: string): { regexLiterals: RegexNode[]; ctorStrings: RegexNode[] } {
  const scriptKind = scriptKindForPath(filePath);
  const sourceFile = ts.createSourceFile(filePath, sourceText, ts.ScriptTarget.Latest, true, scriptKind);

  const regexLiterals: RegexNode[] = [];
  const ctorStrings: RegexNode[] = [];

  function visit(node: ts.Node): void {
    if (node.kind === ts.SyntaxKind.RegularExpressionLiteral) {
      const start = node.getStart(sourceFile);
      const end = node.getEnd();
      const tokenText = node.getText(sourceFile);
      const parsed = splitRegexLiteralToken(tokenText);
      if (parsed) {
        const { line: nodeLine } = sourceFile.getLineAndCharacterOfPosition(start);
        regexLiterals.push({ start, end, pattern: parsed.pattern, flags: parsed.flags, line: nodeLine + 1 });
      }
    }

    // new RegExp('...') or RegExp('...')
    if (ts.isCallExpression(node) || ts.isNewExpression(node)) {
      const callee = node.expression;
      const isRegExpCtor =
        (ts.isIdentifier(callee) && isRegExpCtorName(callee.text)) ||
        (ts.isPropertyAccessExpression(callee) && isRegExpCtorName(callee.name.text));
      if (isRegExpCtor) {
        const args = node.arguments ?? [];
        const first = args[0];
        if (first && ts.isStringLiteral(first)) {
          const start = node.getStart(sourceFile);
          const end = node.getEnd();
          const pattern = first.text; // cooked string value
          let flags = '';
          const second = args[1];
          if (second && ts.isStringLiteral(second)) {
            flags = second.text;
          }
          const { line: nodeLine } = sourceFile.getLineAndCharacterOfPosition(start);
          ctorStrings.push({ start, end, pattern, flags, line: nodeLine + 1 });
        } else if (first && ts.isNoSubstitutionTemplateLiteral(first)) {
          const start = node.getStart(sourceFile);
          const end = node.getEnd();
          const pattern = first.text;
          let flags = '';
          const second = args[1];
          if (second && (ts.isStringLiteral(second) || ts.isNoSubstitutionTemplateLiteral(second))) {
            flags = second.text;
          }
          const { line: nodeLine } = sourceFile.getLineAndCharacterOfPosition(start);
          ctorStrings.push({ start, end, pattern, flags, line: nodeLine + 1 });
        }
      }
    }

    ts.forEachChild(node, visit);
  }
  visit(sourceFile);

  return { regexLiterals, ctorStrings };
}

export function extractRegexLiteralsFromLine(
  sourceText: string,
  line: number,
  filePath = 'file.ts',
): Array<{ pattern: string; flags: string }> {
  const { regexLiterals, ctorStrings } = collectRegexNodes(sourceText, filePath);
  const onLine: RegexNode[] = [];
  for (const n of regexLiterals) {
    if (n.line === line) onLine.push(n);
  }
  for (const n of ctorStrings) {
    if (n.line === line) onLine.push(n);
  }
  onLine.sort((a, b) => a.start - b.start);
  return onLine.map((n) => ({ pattern: n.pattern, flags: n.flags }));
}

export function extractRegexLiteralFromSource(
  sourceText: string,
  line: number,
  textRange?: SonarTextRange,
  filePath = 'file.ts',
): { pattern: string; flags: string } | null {
  const lineStarts = getLineStartOffsets(sourceText);
  const lineIndex = Math.max(0, line - 1);
  const lineStart = lineStarts[lineIndex] ?? 0;
  const lineText = sourceText.split(/\r?\n/)[lineIndex] ?? '';
  const lineEnd = lineStart + lineText.length;

  let targetAbsStart: number | null = null;
  let targetAbsEnd: number | null = null;
  if (textRange && typeof textRange.startOffset === 'number') {
    const trStartLine = (textRange.startLine ?? line) - 1;
    const trEndLine = (textRange.endLine ?? textRange.startLine ?? line) - 1;
    const trStart = (lineStarts[Math.max(0, trStartLine)] ?? 0) + textRange.startOffset;
    const trEnd = (lineStarts[Math.max(0, trEndLine)] ?? 0) + (textRange.endOffset ?? textRange.startOffset);
    targetAbsStart = trStart;
    targetAbsEnd = trEnd;
  } else {
    // No textRange: point at start of the requested line.
    targetAbsStart = lineStart;
    targetAbsEnd = lineStart;
  }

  const { regexLiterals, ctorStrings } = collectRegexNodes(sourceText, filePath);

  // 1) RegularExpressionLiteral whose span contains the SonarQube textRange start.
  if (targetAbsStart !== null) {
    const covering = regexLiterals.find((c) => c.start <= targetAbsStart && c.end >= (targetAbsEnd ?? targetAbsStart));
    if (covering) return { pattern: covering.pattern, flags: covering.flags };
    // Also accept covering by start position alone when end is missing/point-like.
    const coveringStart = regexLiterals.find((c) => c.start <= targetAbsStart && c.end > targetAbsStart);
    if (coveringStart) return { pattern: coveringStart.pattern, flags: coveringStart.flags };
  }

  // 2) StringLiteral first argument of new RegExp(...) / RegExp(...) call on that line.
  const ctorOnLine = ctorStrings.filter((c) => c.line === line);
  if (ctorOnLine.length > 0) {
    if (targetAbsStart !== null) {
      const coveringCtor = ctorOnLine.find((c) => c.start <= targetAbsStart && c.end >= (targetAbsEnd ?? targetAbsStart));
      if (coveringCtor) return { pattern: coveringCtor.pattern, flags: coveringCtor.flags };
    }
    return { pattern: ctorOnLine[0].pattern, flags: ctorOnLine[0].flags };
  }

  // 3) First regex literal on that line.
  const onLine = regexLiterals.filter((c) => c.line === line);
  if (onLine.length > 0) {
    return { pattern: onLine[0].pattern, flags: onLine[0].flags };
  }

  // Fallback: any regex literal covering the position (multi-line literals are rare but safe).
  if (targetAbsStart !== null) {
    const coveringAny = regexLiterals.find((c) => c.start <= targetAbsStart && c.end >= targetAbsStart);
    if (coveringAny) return { pattern: coveringAny.pattern, flags: coveringAny.flags };
  }

  return null;
}

function isSkippedDirName(name: string): boolean {
  return (
    name === 'node_modules' ||
    name === '.git' ||
    name === 'dist' ||
    name === 'runs' ||
    name === 'coverage' ||
    name === '.tirion' ||
    name === '.worktrees' ||
    name === 'test' ||
    name === 'tests' ||
    name === '__tests__' ||
    name === '__mocks__' ||
    name === 'fixtures' ||
    name === 'spec'
  );
}

function isTestFileName(name: string): boolean {
  // Matches /\.(test|spec)\.[cm]?[jt]sx?$/ without nested quantifiers.
  return /\.(test|spec)\.[cm]?[jt]sx?$/.test(name);
}

function hasTestPathSegment(relPath: string): boolean {
  // relPath uses forward slashes; check directory segments only (exclude the file name).
  const parts = relPath.split('/');
  for (let i = 0; i < parts.length - 1; i += 1) {
    const seg = parts[i];
    if (
      seg === 'test' ||
      seg === 'tests' ||
      seg === '__tests__' ||
      seg === '__mocks__' ||
      seg === 'fixtures' ||
      seg === 'spec'
    ) {
      return true;
    }
  }
  return false;
}

export async function scanLocalRegexes(localPath: string, repo: string): Promise<Case[]> {
  const results: Case[] = [];
  const stack: string[] = [localPath];
  // Get tracked files from git once per scan.
  const trackedFiles = getTrackedFiles(localPath);
  while (stack.length > 0) {
    const dir = stack.pop() as string;
    let entries: import('node:fs').Dirent[];
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const ent of entries) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        if (isSkippedDirName(ent.name)) continue;
        stack.push(full);
        continue;
      }
      if (!ent.isFile()) continue;
      if (isTestFileName(ent.name)) continue;
      if (!/\.(?:[cm]?js|[cm]?ts|tsx|jsx)$/.test(ent.name)) continue;
      const rel = path.relative(localPath, full).replace(/\\/g, '/');
      if (hasTestPathSegment(rel)) continue;
      // Skip files that git does not track.
      if (trackedFiles !== null && !trackedFiles.has(rel)) continue;
      const text = await readFileSafe(full);
      if (text === null) continue;
      const lines = text.split(/\r?\n/);
      let inBlockComment = false;
      for (let i = 0; i < lines.length; i += 1) {
        const lineText = lines[i] ?? '';
        const trimmed = lineText.trimStart();
        if (inBlockComment) {
          if (lineText.indexOf('*/') !== -1) {
            inBlockComment = false;
          }
          continue;
        }
        if (trimmed.startsWith('//') || trimmed.startsWith('/*') || trimmed.startsWith('*')) {
          if (trimmed.startsWith('/*')) {
            const closeIdx = lineText.indexOf('*/', lineText.indexOf('/*') + 2);
            if (closeIdx === -1) {
              inBlockComment = true;
            }
          }
          continue;
        }
        const blockStart = lineText.indexOf('/*');
        if (blockStart !== -1) {
          const blockEnd = lineText.indexOf('*/', blockStart + 2);
          if (blockEnd === -1) {
            inBlockComment = true;
          }
          continue;
        }
        const lineCommentIdx = lineText.indexOf('//');
        // literal /.../flags
        const litMatches = lineText.matchAll(/(^|[=(:\s,])\/((?:\\.|[^\/\n])+?)\/([dgimsuvy]*)/g);
        for (const lm of litMatches) {
          const matchIndex = (lm.index ?? 0) + (lm[1] ?? '').length;
          if (lineCommentIdx !== -1 && matchIndex > lineCommentIdx) continue;
          const pattern = lm[2] ?? '';
          const flags = lm[3] ?? '';
          if (pattern.length === 0) continue;
          const parsed = parseLiteral(`/${pattern}/${flags}`);
          if (!parsed) continue;
          const diag = checkRegex(parsed);
          if (diag.status === 'vulnerable') {
            results.push({
              id: makeCaseId(repo, rel, i + 1, parsed.source, parsed.flags),
              repo,
              file: rel,
              line: i + 1,
              pattern: parsed.source,
              flags: parsed.flags,
              source: 'scan',
            });
          }
        }
        // new RegExp("...")
        const reCtor = lineText.match(/\bnew\s+RegExp\(\s*(['"`])((?:\\.|(?!\1).)*)\1\s*(?:,\s*(['"`])([dgimsuvy]*)\3\s*)?\)/);
        if (reCtor) {
          const ctorIndex = reCtor.index ?? 0;
          if (lineCommentIdx !== -1 && ctorIndex > lineCommentIdx) {
            continue;
          }
          const raw = reCtor[2] ?? '';
          const flags = reCtor[4] ?? '';
          // Unescape basic sequences for constructor strings.
          const pattern = raw.replace(/\\\\/g, '\\');
          try {
            // eslint-disable-next-line no-new
            new RegExp(pattern, flags);
          } catch {
            continue;
          }
          const parsed = { source: pattern, flags };
          const diag = checkRegex(parsed);
          if (diag.status === 'vulnerable') {
            results.push({
              id: makeCaseId(repo, rel, i + 1, parsed.source, parsed.flags),
              repo,
              file: rel,
              line: i + 1,
              pattern: parsed.source,
              flags: parsed.flags,
              source: 'scan',
            });
          }
        }
      }
    }
  }
  return results;
}

export async function scout(
  sonar: SonarClient,
  target: { repo: string; sonarProjectKey: string; localPath: string },
): Promise<Case[]> {
  const cases: Case[] = [];
  const seen = new Set<string>();

  // 1) Sonar issues
  const trackedFiles = getTrackedFiles(target.localPath);
  try {
    const issues = await sonar.issues(target.sonarProjectKey, [
      'javascript:S5852',
      'typescript:S5852',
      'javascript:S8786',
      'typescript:S8786',
    ]);
    for (const issue of issues) {
      const file = extractComponentPath(issue.component);
      const normalizedFile = file.replace(/\\/g, '/');
      if (trackedFiles !== null && !trackedFiles.has(normalizedFile)) {
        continue;
      }
      const line = issue.line ?? lineFromMessage(issue.message);
      const extracted = extractRegexFromMessage(issue.message);
      const textRange = (issue as { textRange?: SonarTextRange }).textRange;
      let pattern = extracted?.pattern;
      let flags = extracted?.flags ?? '';
      // Always prefer the full regex literal from the source at the issue location.
      const abs = normalizeLocalPath(target.localPath, file);
      const text = await readFileSafe(abs);
      if (text !== null) {
        const fromSource = extractRegexLiteralFromSource(text, line, textRange, abs);
        if (fromSource) {
          pattern = fromSource.pattern;
          flags = fromSource.flags;
        } else if (!pattern) {
          // last-resort: first regex literal on the line
          const lines = text.split(/\r?\n/);
          const lineText = lines[Math.max(0, line - 1)] ?? '';
          const m = lineText.match(/\/((?:\\.|[^\/\n])+?)\/([dgimsuvy]*)/);
          if (m) {
            pattern = m[1];
            flags = m[2] ?? '';
          }
        }
      }
      if (!pattern) {
        // skip issues we cannot map to a concrete regex
        continue;
      }
      const id = makeCaseId(target.repo, file, line, pattern, flags);
      if (seen.has(id)) continue;
      seen.add(id);
      cases.push({
        id,
        repo: target.repo,
        file,
        line,
        pattern,
        flags,
        sonarIssueKey: issue.key,
        sonarRule: issue.rule,
        source: 'sonar',
      });
    }
  } catch {
    // Sonar may be unavailable; local scan can still find cases.
  }

  // 2) Local scan (acorn/recheck-backed via checkRegex on literals)
  try {
    const localCases = await scanLocalRegexes(target.localPath, target.repo);
    for (const c of localCases) {
      if (seen.has(c.id)) continue;
      seen.add(c.id);
      cases.push(c);
    }
  } catch {
    // ignore local scan errors; return whatever we have
  }

  return cases;
}

export async function prosecute(
  c: Case,
  opts?: { timeoutMs?: number; slowMs?: number },
): Promise<Prosecution> {
  const timeoutMs = opts?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const slowMs = opts?.slowMs ?? DEFAULT_SLOW_MS;
  const literal = { source: c.pattern, flags: c.flags };
  const diag = checkRegex(literal);

  let attack = 'a'.repeat(50000);
  let attackLength = 50000;
  if (diag.status === 'vulnerable') {
    // pick a representative length for the main attack
    attackLength = 50000;
    attack = buildAttackString(diag, attackLength);
  }

  const beforeMs = timeAttack(literal, attack, timeoutMs);
  const growth = diag.status === 'vulnerable'
    ? growthCurve(literal, diag, DEFAULT_GROWTH_LENGTHS, timeoutMs)
    : DEFAULT_GROWTH_LENGTHS.map((len) => ({ len, ms: timeAttack(literal, 'a'.repeat(len), timeoutMs) }));

  const worst = maxMs([beforeMs, ...growth.map((g) => g.ms)]);
  const confirmed = asNumber(worst) >= slowMs;

  // Reachability is computed from the case file contents when available.
  // Caller can pass a local file path by setting c.file to an absolute path; otherwise unknown.
  let reachability: { label: 'user-input' | 'internal' | 'unknown'; reason: string } = {
    label: 'unknown',
    reason: 'no source text provided to prosecutor; reachability not computed',
  };
  // Heuristic: if file exists on disk (absolute or cwd-relative), scan it.
  const filePath = path.isAbsolute(c.file) ? c.file : path.resolve(process.cwd(), c.file);
  const sourceText = await readFileSafe(filePath);
  if (sourceText !== null) {
    reachability = detectReachability(sourceText, c.line);
  }

  return {
    confirmed,
    beforeMs,
    attack,
    attackLength,
    growth,
    reachability,
  };
}

function runCommand(cmd: string, cwd: string): { ok: boolean; output: string; exitCode: number | null } {
  const r = spawnSync(cmd, {
    cwd,
    shell: true,
    encoding: 'utf8',
    timeout: 120000,
    maxBuffer: 10 * 1024 * 1024,
  });
  const output = `${r.stdout ?? ''}${r.stderr ?? ''}`.trim();
  if (r.error) {
    const errOut = `${r.error.message}\n${output}`.trim();
    const code = typeof r.status === 'number' ? r.status : null;
    return { ok: false, output: errOut, exitCode: code };
  }
  return { ok: r.status === 0, output, exitCode: typeof r.status === 'number' ? r.status : null };
}

export async function witness(
  c: Case,
  newSource: string,
  newFlags: string,
  prosecution: Prosecution,
  opts: { worktree: string; testCmd?: string },
): Promise<Witness> {
  const oldLiteral = { source: c.pattern, flags: c.flags };
  const newLiteral = { source: newSource, flags: newFlags };

  let safe = false;
  try {
    const diag = checkRegex(newLiteral);
    safe = diag.status === 'safe';
  } catch {
    safe = false;
  }

  let afterMs: number | 'timeout' = 'timeout';
  try {
    afterMs = timeAttack(newLiteral, prosecution.attack, DEFAULT_TIMEOUT_MS);
  } catch {
    afterMs = 'timeout';
  }
  const attackFixed = asNumber(afterMs) < FIXED_MS;

  let equiv: Witness['equivalence'];
  try {
    equiv = equivalenceIsolated(oldLiteral, newLiteral);
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    equiv = { verdict: 'unprovable', examples: [], reason: `equivalence proof stopped: error: ${reason}` };
  }

  let testsPass: boolean | null = null;
  let testsExitCode: number | null = null;
  let testsOutput = '';
  if (opts.testCmd && opts.testCmd.trim().length > 0) {
    const res = runCommand(opts.testCmd, opts.worktree);
    testsPass = res.ok;
    testsExitCode = res.exitCode;
    testsOutput = res.output.slice(-4000);
  }

  return {
    safe,
    attackFixed,
    afterMs,
    equivalence: equiv,
    testsPass,
    testsExitCode,
    testsOutput,
  };
}

function redactSecrets(text: string): string {
  return text
    .replace(/(sk-[A-Za-z0-9_-]+)/g, '[REDACTED]')
    .replace(/(ghp_[A-Za-z0-9]+)/g, '[REDACTED]')
    .replace(/(Bearer\s+)[A-Za-z0-9._-]+/gi, '$1[REDACTED]');
}

function deterministicExplain(kind: 'why' | 'changed' | 'report', facts: Record<string, unknown>): string {
  if (kind === 'why') {
    const before = facts.beforeMs ?? facts.ms ?? 'unknown';
    const label = facts.reachability ?? 'unknown';
    const reason = facts.reason ?? '';
    const file = facts.file ?? 'the flagged location';
    return `The regex at ${String(file)} was confirmed slow (${String(before)} ms on the attack input) and is ${String(label)} (${String(reason)}). Rewriting it removes catastrophic backtracking risk.`;
  }
  if (kind === 'changed') {
    const verdict = facts.verdict ?? 'unknown';
    const examples = Array.isArray(facts.examples) ? (facts.examples as string[]) : [];
    if (verdict === 'equivalent') {
      return 'The rewrite preserves behavior on the checked cases and removes the catastrophic backtracking pattern.';
    }
    if (verdict === 'different') {
      const sample = examples.slice(0, 3).map((e) => JSON.stringify(e)).join(', ');
      return `The rewrite changes behavior on some inputs (${examples.length} example(s): ${sample}). It needs human review.`;
    }
    return `The rewrite could not be proven equivalent automatically (${String(facts.reason ?? 'no reason given')}). Manual review is required.`;
  }
  // report
  const found = facts.found ?? 0;
  const confirmed = facts.confirmed ?? 0;
  const merged = facts.merged ?? 0;
  const needsYou = facts.needsYou ?? 0;
  return `Backtrack scanned ${String(found)} case(s), confirmed ${String(confirmed)} vulnerable regex(es), merged ${String(merged)} safe fix(es), and left ${String(needsYou)} case(s) needing human review.`;
}

async function callModelExplain(kind: 'why' | 'changed' | 'report', facts: Record<string, unknown>): Promise<string> {
  const apiKey = process.env.FREEAI_API_KEY;
  const baseUrl = process.env.FREEAI_BASE_URL;
  const model = process.env.OMEGA_MODEL ?? 'gpt-4o-mini';
  if (!apiKey || !baseUrl) {
    return deterministicExplain(kind, facts);
  }

  const system = 'You write short, factual security explanations. Use only the facts given. Do not guess. No emojis. No em dash character.';
  const user = `Kind: ${kind}\nFacts (JSON): ${JSON.stringify(facts)}\nWrite 1-3 short sentences.`;

  try {
    // Use OpenAI-compatible chat completions directly to honor FREEAI_BASE_URL.
    const url = baseUrl.replace(/\/$/, '') + '/chat/completions';
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
        temperature: 0.2,
        max_tokens: 200,
      }),
    });
    if (!res.ok) {
      return deterministicExplain(kind, facts);
    }
    const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const text = data.choices?.[0]?.message?.content?.trim();
    if (!text) return deterministicExplain(kind, facts);
    // Safety: never leak secrets and never include em dash.
    return redactSecrets(text).replace(/\u2014/g, '-');
  } catch {
    return deterministicExplain(kind, facts);
  }
}

export function createCrew(opts?: { model?: string }): { agents: unknown[]; explain(kind: 'why' | 'changed' | 'report', facts: object): Promise<string> } {
  const scoutTool = tool({
    name: 'scan_target',
    description: 'Scan a target for vulnerable regex cases. Deterministic wrapper over Sonar results and local scan.',
    inputSchema: {
      repo: 'string',
      sonarProjectKey: 'string',
      localPath: 'string',
    },
    execute: async ({ repo, sonarProjectKey, localPath }: { repo: string; sonarProjectKey: string; localPath: string }) => {
      // Minimal stub: local-only scan when sonar client is not wired; real wiring happens in runner.
      // Return a marker so the tool is usable in isolation.
      return { ok: true, repo, sonarProjectKey, localPath, note: 'scout tool stub; runner provides SonarClient' };
    },
  });

  const prosecuteToolDef = tool({
    name: 'prosecute_case',
    description: 'Prove a regex is vulnerable by running a timed attack in a child process.',
    inputSchema: { id: 'string', pattern: 'string', flags: 'string', file: 'string', line: 'number' },
    execute: async ({ id, pattern, flags, file, line }: { id: string; pattern: string; flags: string; file: string; line: number }) => {
      const c: Case = { id, repo: 'local', file, line, pattern, flags, source: 'scan' };
      // any: omega-core tool execute return is typed as JsonValue; Prosecution is a plain JSON-safe object but lacks a JsonValue index signature.
      return (await prosecute(c)) as any;
    },
  });

  const witnessToolDef = tool({
    name: 'witness_fix',
    description: 'Check a rewritten regex for safety, attack fix, equivalence, and tests.',
    inputSchema: {
      pattern: 'string',
      flags: 'string',
      newSource: 'string',
      newFlags: 'string',
      attack: 'string',
      attackLength: 'number',
      worktree: 'string',
      testCmd: 'string',
    },
    execute: async (input: { pattern: string; flags: string; newSource: string; newFlags: string; attack: string; attackLength: number; worktree: string; testCmd?: string }) => {
      const c: Case = { id: 'manual', repo: 'local', file: 'unknown', line: 1, pattern: input.pattern, flags: input.flags, source: 'scan' };
      const prosecutionResult: Prosecution = {
        confirmed: true,
        beforeMs: 'timeout',
        attack: input.attack,
        attackLength: input.attackLength,
        growth: [],
        reachability: { label: 'unknown', reason: 'manual witness invocation' },
      };
      // any: omega-core tool execute return is typed as JsonValue; Witness is a plain JSON-safe object but lacks a JsonValue index signature.
      return (await witness(c, input.newSource, input.newFlags, prosecutionResult, { worktree: input.worktree, testCmd: input.testCmd })) as any;
    },
  });

  const gateTool = tool({
    name: 'gate_decision',
    description: 'Compute a deterministic merge/park decision from witness and gate facts.',
    inputSchema: { attackFixed: 'boolean', equivalence: 'string', testsPass: 'boolean', gate: 'string' },
    execute: async ({ attackFixed, equivalence, testsPass, gate }: { attackFixed: boolean; equivalence: string; testsPass: boolean | null; gate: string }) => {
      const reasons: string[] = [];
      if (!attackFixed) reasons.push('attack not fixed');
      if (equivalence !== 'equivalent') reasons.push(`equivalence ${equivalence}`);
      if (testsPass === false) reasons.push('tests failed');
      if (gate !== 'OK') reasons.push(`quality gate ${gate}`);
      const decision = reasons.length === 0 ? 'merged' : (attackFixed ? 'needs-human' : 'failed');
      return { decision, reasons };
    },
  });

  const modelName = opts?.model ?? process.env.OMEGA_MODEL ?? 'gpt-4o-mini';

  const scoutAgent = agent({
    id: 'scout',
    name: 'Scout',
    instructions: 'Find vulnerable regex cases from Sonar and local scan. Report facts only.',
    model: modelName,
    tools: [scoutTool],
    handoffs: ['prosecutor'],
  });

  const prosecutorAgent = agent({
    id: 'prosecutor',
    name: 'Prosecutor',
    instructions: 'Confirm each case with a timed attack. Compute reachability deterministically. Explain why it matters in 2 sentences using only provided facts.',
    model: modelName,
    tools: [prosecuteToolDef],
    handoffs: ['fixer-desk'],
  });

  const fixerDeskAgent = agent({
    id: 'fixer-desk',
    name: 'Fixer Desk',
    instructions: 'Hand the case to Tirion for a minimal regex rewrite. Never change code yourself; only prepare facts for the fixer.',
    model: modelName,
    tools: [],
    handoffs: ['witness'],
  });

  const witnessAgent = agent({
    id: 'witness',
    name: 'Witness',
    instructions: 'Verify the fix deterministically: safety, attack timing, equivalence, tests. Summarize any behavior changes in plain English using only facts.',
    model: modelName,
    tools: [witnessToolDef],
    handoffs: ['gatekeeper'],
  });

  const gatekeeperAgent = agent({
    id: 'gatekeeper',
    name: 'Gatekeeper',
    instructions: 'Decide merge or park from deterministic evidence and Sonar quality gate status. Never merge when any required check fails.',
    model: modelName,
    tools: [gateTool],
    handoffs: ['reporter'],
  });

  const reporterAgent = agent({
    id: 'reporter',
    name: 'Reporter',
    instructions: 'Write the morning report prose from facts. Be clear and factual.',
    model: modelName,
    tools: [],
    handoffs: [],
  });

  return {
    agents: [scoutAgent, prosecutorAgent, fixerDeskAgent, witnessAgent, gatekeeperAgent, reporterAgent],
    async explain(kind: 'why' | 'changed' | 'report', facts: object): Promise<string> {
      return await callModelExplain(kind, facts as Record<string, unknown>);
    },
  };
}
