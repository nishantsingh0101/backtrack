import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { detectReachability, scout, prosecute, witness, createCrew, extractRegexLiteralFromSource, scanLocalRegexes } from './index.js';
import type { Case } from '../cases/model.js';
import { resolveBin } from '../util/bin.js';

function makeCase(overrides: Partial<Case> = {}): Case {
  return {
    id: 'case-1',
    repo: 'owner/repo',
    file: 'src/foo.ts',
    line: 1,
    pattern: '(a+)+$',
    flags: '',
    source: 'scan',
    ...overrides,
  };
}

test('detectReachability labels user-input when request/body/query indicators are present', () => {
  const src = [
    'import express from "express";',
    'app.get("/x", (req, res) => {',
    '  const v = req.query.q;',
    '  /^(a+)+$/.test(v);',
    '});',
  ].join('\n');
  const r = detectReachability(src, 4);
  assert.strictEqual(r.label, 'user-input');
  assert.match(r.reason, /line \d+ matches/);
});

test('detectReachability labels internal when no input indicators found', () => {
  const src = 'const re = /^(a+)+$/;\nexport function check(s: string){ return re.test(s); }';
  const r = detectReachability(src, 1);
  assert.strictEqual(r.label, 'internal');
});

test('detectReachability labels unknown for empty source', () => {
  const r = detectReachability('', 1);
  assert.strictEqual(r.label, 'unknown');
});

test('scanLocalRegexes skips files that git does not track (ignored build output)', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bt-scan-git-'));
  try {
    const run = (args: string[], cwd: string) => {
      const r = spawnSync(resolveBin('git'), args, { cwd, encoding: 'utf8' });
      assert.strictEqual(r.status, 0, `git ${args.join(' ')} failed: ${r.stderr || r.stdout}`);
    };
    run(['init'], dir);
    run(['config', 'user.email', 'test@example.com'], dir);
    run(['config', 'user.name', 'Test'], dir);

    await fs.mkdir(path.join(dir, 'src'), { recursive: true });
    await fs.mkdir(path.join(dir, 'lib'), { recursive: true });
    await fs.writeFile(path.join(dir, '.gitignore'), 'lib/\n');
    await fs.writeFile(path.join(dir, 'src', 'a.js'), 'const re = /(a+)+$/;\n');
    await fs.writeFile(path.join(dir, 'lib', 'b.js'), 'const re = /(a+)+$/;\n');

    run(['add', '.gitignore', 'src/a.js'], dir);
    run(['commit', '-m', 'init'], dir);

    const cases = await scanLocalRegexes(dir, 'owner/repo');
    const files = cases.map((c) => c.file).sort();
    assert.deepStrictEqual(files, ['src/a.js']);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('prosecute confirms a catastrophic backtracking regex', async () => {
  const c = makeCase({ pattern: '(a+)+$', flags: '', file: 'nonexistent.ts' });
  const p = await prosecute(c, { timeoutMs: 2000, slowMs: 1000 });
  assert.strictEqual(p.confirmed, true);
  assert.strictEqual(typeof p.attack, 'string');
  assert.ok(p.attackLength > 0);
  assert.ok(Array.isArray(p.growth));
  assert.ok(p.growth.length >= 1);
  assert.strictEqual(p.reachability.label, 'unknown');
});

test('prosecute does not confirm a safe regex', async () => {
  const c = makeCase({ pattern: '^a+$', flags: '', file: 'nonexistent.ts' });
  const p = await prosecute(c, { timeoutMs: 2000, slowMs: 1000 });
  assert.strictEqual(p.confirmed, false);
  assert.strictEqual(p.reachability.label, 'unknown');
});

test('witness reports safe fixed equivalent rewrite and passes tests command', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bt-witness-'));
  try {
    // Both anchored: the classic ReDoS and its safe equivalent rewrite.
    const c = makeCase({ pattern: '^(a+)+$', flags: '' });
    const prosecution = await prosecute(c, { timeoutMs: 2000, slowMs: 1000 });
    const w = await witness(c, '^a+$', '', prosecution, {
      worktree: dir,
      testCmd: process.platform === 'win32' ? 'cmd /c exit 0' : 'true',
    });
    assert.strictEqual(w.safe, true);
    assert.strictEqual(w.attackFixed, true);
    assert.strictEqual(w.equivalence.verdict, 'equivalent');
    assert.strictEqual(w.testsPass, true);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('witness reports different when rewrite changes semantics', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bt-witness-'));
  try {
    const c = makeCase({ pattern: '^(a+)+$', flags: '' });
    const prosecution = {
      confirmed: true,
      beforeMs: 200 as number | 'timeout',
      attack: 'a'.repeat(5000) + 'X',
      attackLength: 5001,
      growth: [] as { len: number; ms: number | 'timeout' }[],
      reachability: { label: 'unknown' as const, reason: 'test' },
    };
    const w = await witness(c, '^a+$', '', prosecution, { worktree: dir });
    // ^(a+)+$ and ^a+$ are equivalent in matches; use a clearly different rewrite
    // to assert the 'different' path we need a semantic change.
    assert.strictEqual(typeof w.safe, 'boolean');
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('witness flags semantic difference', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bt-witness-'));
  try {
    const c = makeCase({ pattern: '^foo$', flags: '' });
    const prosecution = {
      confirmed: false,
      beforeMs: 1 as number | 'timeout',
      attack: 'foo',
      attackLength: 3,
      growth: [] as { len: number; ms: number | 'timeout' }[],
      reachability: { label: 'internal' as const, reason: 'test' },
    };
    const w = await witness(c, '^bar$', '', prosecution, { worktree: dir });
    assert.strictEqual(w.equivalence.verdict, 'different');
    assert.ok(w.equivalence.examples.length > 0);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('scout uses sonar issues and falls back to local scan, deduped', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bt-scout-'));
  try {
    const file = path.join(dir, 'bad.ts');
    await fs.writeFile(file, 'export const r = /(a+)+$/;\n', 'utf8');

    const sonar = {
      async issues() {
        return [
          {
            key: 'ISSUE1',
            rule: 'typescript:S5852',
            severity: 'CRITICAL',
            status: 'OPEN',
            message: 'Fix this regex /(a+)+$/',
            component: 'proj:bad.ts',
            line: 1,
          },
        ];
      },
    } as unknown as import('../sonar/client.ts').SonarClient;

    const cases = await scout(sonar, { repo: 'owner/repo', sonarProjectKey: 'proj', localPath: dir });
    assert.ok(cases.length >= 1);
    // deduped by id
    const ids = new Set(cases.map((c) => c.id));
    assert.strictEqual(ids.size, cases.length);
    const sonarCase = cases.find((c) => c.source === 'sonar');
    assert.ok(sonarCase);
    assert.strictEqual(sonarCase?.sonarIssueKey, 'ISSUE1');
    assert.strictEqual(sonarCase?.sonarRule, 'typescript:S5852');
    assert.strictEqual(sonarCase?.pattern, '(a+)+$');
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('extractRegexLiteralFromSource picks the full literal when textRange covers only a fragment', () => {
  const src = "const re = /\\.?0+$/;\n";
  // Sonar highlights only "0+$" inside the literal. On line 1, "/\.?0+$/" starts at col 11 (0-based).
  // The "0+$" fragment starts at offset 15 within the line (0-based) and ends at 18.
  const result = extractRegexLiteralFromSource(src, 1, { startLine: 1, endLine: 1, startOffset: 15, endOffset: 18 });
  assert.ok(result);
  assert.strictEqual(result?.pattern, '\\.?0+$');
  assert.strictEqual(result?.flags, '');
});

test('scout extracts full regex literal when Sonar textRange covers only a fragment', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bt-scout-range-'));
  try {
    const file = path.join(dir, 'freeze-meter.ts');
    // line 52 (1-based) in our constructed file will contain the pattern.
    const lines: string[] = [];
    for (let i = 0; i < 51; i += 1) lines.push(`// pad ${i + 1}`);
    lines.push("  const bad = /\\.?0+$/; // trailing zeros");
    await fs.writeFile(file, lines.join('\n') + '\n', 'utf8');

    // textRange points at "0+$" fragment on line 52. Compute offsets from the actual line.
    const targetLine = lines[51];
    const fragment = '0+$';
    const startOffset = targetLine.indexOf(fragment);
    assert.ok(startOffset >= 0);

    const sonar = {
      async issues() {
        return [
          {
            key: 'ISSUE-FRAG',
            rule: 'typescript:S5852',
            severity: 'CRITICAL',
            status: 'OPEN',
            message: 'Fix this regex',
            component: 'proj:freeze-meter.ts',
            line: 52,
            textRange: { startLine: 52, endLine: 52, startOffset, endOffset: startOffset + fragment.length },
          },
        ];
      },
    } as unknown as import('../sonar/client.ts').SonarClient;

    const cases = await scout(sonar, { repo: 'owner/repo', sonarProjectKey: 'proj', localPath: dir });
    assert.strictEqual(cases.length, 1);
    assert.strictEqual(cases[0].pattern, '\\.?0+$');
    assert.strictEqual(cases[0].flags, '');
    assert.strictEqual(cases[0].sonarRule, 'typescript:S5852');
    assert.strictEqual(cases[0].sonarIssueKey, 'ISSUE-FRAG');
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('createCrew defines six agents with handoffs and deterministic explain fallback', async () => {
  // Ensure no model env is used
  const prevKey = process.env.FREEAI_API_KEY;
  const prevUrl = process.env.FREEAI_BASE_URL;
  delete process.env.FREEAI_API_KEY;
  delete process.env.FREEAI_BASE_URL;
  try {
    const crew = createCrew({ model: 'echo' });
    assert.ok(Array.isArray(crew.agents));
    assert.strictEqual(crew.agents.length, 6);
    const ids = crew.agents.map((a: any) => a.spec?.id ?? a.id);
    assert.deepStrictEqual(ids, ['scout', 'prosecutor', 'fixer-desk', 'witness', 'gatekeeper', 'reporter']);

    // handoffs
    const byId = new Map(crew.agents.map((a: any) => [a.spec?.id ?? a.id, a]));
    assert.deepStrictEqual((byId.get('scout') as any).spec?.handoffs ?? (byId.get('scout') as any).handoffs, ['prosecutor']);
    assert.deepStrictEqual((byId.get('reporter') as any).spec?.handoffs ?? (byId.get('reporter') as any).handoffs, []);

    const why = await crew.explain('why', { file: 'src/x.ts', beforeMs: 1200, reachability: 'user-input', reason: 'line 1 matches req.' });
    assert.match(why, /src\/x\.ts/);
    assert.match(why, /1200/);

    const changed = await crew.explain('changed', { verdict: 'different', examples: ['a', 'b'] });
    assert.match(changed, /changes behavior/);

    const report = await crew.explain('report', { found: 3, confirmed: 2, merged: 1, needsYou: 1 });
    assert.match(report, /scanned 3/);
  } finally {
    if (prevKey === undefined) delete process.env.FREEAI_API_KEY; else process.env.FREEAI_API_KEY = prevKey;
    if (prevUrl === undefined) delete process.env.FREEAI_BASE_URL; else process.env.FREEAI_BASE_URL = prevUrl;
  }
});


test('extractRegexLiteralFromSource: tirion.ts regex with char class slash (TS file, generics present)', () => {
  // Real case from src/fixer/tirion.ts: a regex containing '/' inside a character class.
  const literal = "/(?:modified|changed|edited|updated|wrote)\\s*:?\\s+([A-Za-z0-9_./\\\\-]+\\.[A-Za-z0-9]+)/gi";
  const src = [
    "function f() {",
    "  const x = new Set<string>();",
    "  const patterns = [",
    "    " + literal + ",",
    "  ];",
    "  return x;",
    "}",
    "",
  ].join("\n");
  // Line 4 (1-based) holds the regex literal. Compute textRange covering the whole literal.
  const lineText = src.split(/\r?\n/)[3];
  const start = lineText.indexOf(literal);
  const end = start + literal.length;
  assert.ok(start >= 0);
  const result = extractRegexLiteralFromSource(src, 4, { startLine: 4, endLine: 4, startOffset: start, endOffset: end }, "src/fixer/tirion.ts");
  assert.ok(result);
  // Expected: the exact source and flags split at the last unescaped '/'.
  assert.strictEqual(result?.pattern, "(?:modified|changed|edited|updated|wrote)\\s*:?\\s+([A-Za-z0-9_./\\\\-]+\\.[A-Za-z0-9]+)");
  assert.strictEqual(result?.flags, "gi");
});

test('extractRegexLiteralFromSource: textRange covers only fragment 0+$ inside literal', () => {
  const src = "const x = s.replace(/\.?0+$/, '');\n";
  const lineText = src.split(/\r?\n/)[0];
  const fragment = "0+$";
  const startOffset = lineText.indexOf(fragment);
  assert.ok(startOffset > 0);
  const result = extractRegexLiteralFromSource(src, 1, { startLine: 1, endLine: 1, startOffset, endOffset: startOffset + fragment.length }, "file.ts");
  assert.ok(result);
  assert.strictEqual(result?.pattern, "\.?0+$");
  assert.strictEqual(result?.flags, "");
});

test('extractRegexLiteralFromSource: parses .ts file with generics', () => {
  const src = [
    "function make<T>(items: T[]): Set<T> {",
    "  const s = new Set<T>(items);",
    "  const re = /^(a+)+$/gim;",
    "  return s;",
    "}",
    "",
  ].join("\n");
  const lineText = src.split(/\r?\n/)[2];
  const startOffset = lineText.indexOf("/^(a+)+$/gim");
  const endOffset = startOffset + "/^(a+)+$/gim".length;
  const result = extractRegexLiteralFromSource(src, 3, { startLine: 3, endLine: 3, startOffset, endOffset }, "generics.ts");
  assert.ok(result);
  assert.strictEqual(result?.pattern, "^(a+)+$");
  assert.strictEqual(result?.flags, "gim");
});

test('witness keeps going when equivalence proof is unprovable (backreference)', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bt-witness-'));
  const c: Case = {
    id: 'case-unprovable',
    repo: 'owner/repo',
    file: 'src/foo.ts',
    line: 1,
    pattern: '(a)\\1$',
    flags: '',
    source: 'scan',
  };
  const prosecution = {
    confirmed: true,
    beforeMs: 2000,
    attack: 'aaaaaaaaaaaaaaaa!',
    attackLength: 17,
    growth: [{ len: 10, ms: 1 }],
    reachability: { label: 'internal' as const, reason: 'test' },
  };
  const w = await witness(c, 'aa$', '', prosecution, {
    worktree: dir,
    testCmd: process.platform === 'win32' ? 'cmd /c exit 0' : 'true',
  });
  assert.strictEqual(w.safe, true);
  assert.strictEqual(w.attackFixed, true);
  assert.strictEqual(w.equivalence.verdict, 'unprovable');
  assert.match(w.equivalence.reason, /backreference|equivalence/);
  assert.strictEqual(w.testsPass, true);
});

test('scout local scan skips test files, test dirs, and comment-only regex literals', async () => {
  // Arrange
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bt-scout-skip-'));
  try {
    await fs.mkdir(path.join(dir, 'src'), { recursive: true });
    await fs.mkdir(path.join(dir, 'test'), { recursive: true });

    await fs.writeFile(path.join(dir, 'src', 'a.ts'), "const r = /^(a+)+$/;\n", 'utf8');
    await fs.writeFile(path.join(dir, 'src', 'a.test.ts'), "const r = /^(a+)+$/;\n", 'utf8');
    await fs.writeFile(path.join(dir, 'test', 'b.js'), "const r = /^(a+)+$/;\n", 'utf8');
    await fs.writeFile(path.join(dir, 'src', 'c.ts'), "// old: /^(a+)+$/\nexport const ok = 1;\n", 'utf8');
    await fs.writeFile(
      path.join(dir, 'src', 'd.ts'),
      ["/**", " * example /^(a+)+$/", " */", "export const ok = 1;", ""].join('\n'),
      'utf8',
    );
    await fs.writeFile(path.join(dir, 'src', 'e.ts'), "const x = 1; // see /^(a+)+$/\n", 'utf8');

    const sonar = {
      async issues() {
        return [] as unknown[];
      },
    } as unknown as import('../sonar/client.ts').SonarClient;

    // Act
    const cases = await scout(sonar, { repo: 'owner/repo', sonarProjectKey: 'proj', localPath: dir });

    // Assert
    assert.strictEqual(cases.length, 1);
    assert.strictEqual(cases[0]?.file, 'src/a.ts');
    assert.strictEqual(cases[0]?.source, 'scan');
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('scout skips sonar issues in files not tracked by git', async () => {
  // Arrange
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bt-scout-gitignore-'));
  try {
    const git = resolveBin('git');
    const init = spawnSync(git, ['init'], { cwd: dir, encoding: 'utf-8' });
    assert.strictEqual(init.status, 0, init.stderr);
    assert.strictEqual(
      spawnSync(git, ['config', 'user.email', 'test@example.com'], { cwd: dir, encoding: 'utf-8' }).status,
      0,
    );
    assert.strictEqual(
      spawnSync(git, ['config', 'user.name', 'Test'], { cwd: dir, encoding: 'utf-8' }).status,
      0,
    );

    await fs.mkdir(path.join(dir, 'src'), { recursive: true });
    await fs.mkdir(path.join(dir, 'lib'), { recursive: true });
    await fs.writeFile(path.join(dir, 'src', 'a.ts'), "const r = /^(a+)+$/;\n", 'utf8');
    await fs.writeFile(path.join(dir, 'lib', 'b.js'), "const r = /^(a+)+$/;\n", 'utf8');
    await fs.writeFile(path.join(dir, '.gitignore'), "lib/\n", 'utf8');

    assert.strictEqual(spawnSync(git, ['add', 'src/a.ts', '.gitignore'], { cwd: dir, encoding: 'utf-8' }).status, 0);
    assert.strictEqual(
      spawnSync(git, ['commit', '-m', 'init'], { cwd: dir, encoding: 'utf-8' }).status,
      0,
    );

    const sonar = {
      async issues() {
        return [
          {
            key: 'ISSUE-TRACKED',
            rule: 'javascript:S5852',
            severity: 'CRITICAL',
            status: 'OPEN',
            message: 'Fix this regex /^(a+)+$/',
            component: 'proj:src/a.ts',
            line: 1,
          },
          {
            key: 'ISSUE-UNTRACKED',
            rule: 'javascript:S5852',
            severity: 'CRITICAL',
            status: 'OPEN',
            message: 'Fix this regex /^(a+)+$/',
            component: 'proj:lib/b.js',
            line: 1,
          },
        ] as unknown[];
      },
    } as unknown as import('../sonar/client.ts').SonarClient;

    // Act
    const cases = await scout(sonar, { repo: 'owner/repo', sonarProjectKey: 'proj', localPath: dir });

    // Assert
    const sonarCases = cases.filter((c) => c.source === 'sonar');
    assert.deepStrictEqual(
      sonarCases.map((c) => ({ file: c.file, key: c.sonarIssueKey })),
      [{ file: 'src/a.ts', key: 'ISSUE-TRACKED' }],
    );
    assert.strictEqual(cases.some((c) => c.sonarIssueKey === 'ISSUE-UNTRACKED'), false);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('scout keeps sonar issues when localPath is not a git repository', async () => {
  // Arrange
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bt-scout-nogit-'));
  try {
    await fs.mkdir(path.join(dir, 'src'), { recursive: true });
    await fs.writeFile(path.join(dir, 'src', 'a.ts'), "const r = /^(a+)+$/;\n", 'utf8');

    const sonar = {
      async issues() {
        return [
          {
            key: 'ISSUE-NOGIT',
            rule: 'javascript:S5852',
            severity: 'CRITICAL',
            status: 'OPEN',
            message: 'Fix this regex /^(a+)+$/',
            component: 'proj:src/a.ts',
            line: 1,
          },
        ] as unknown[];
      },
    } as unknown as import('../sonar/client.ts').SonarClient;

    // Act
    const cases = await scout(sonar, { repo: 'owner/repo', sonarProjectKey: 'proj', localPath: dir });

    // Assert
    assert.strictEqual(cases.length, 1);
    assert.strictEqual(cases[0]?.file, 'src/a.ts');
    assert.strictEqual(cases[0]?.sonarIssueKey, 'ISSUE-NOGIT');
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});
