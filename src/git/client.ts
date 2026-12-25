import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, isAbsolute, resolve } from "node:path";

export interface GitClientOptions {
  cwd?: string;
  execFn?: typeof spawnSync;
}

export interface PrInfo {
  number: number;
  url: string;
  headRefName: string;
  title: string;
}

export class HookBlockedError extends Error {
  readonly hookName: string;
  readonly outputTail: string;

  constructor(message: string, hookName: string, outputTail: string) {
    super(message);
    this.name = "HookBlockedError";
    this.hookName = hookName;
    this.outputTail = outputTail;
  }
}

export class GitClient {
  private cwd: string;
  private execFn: typeof spawnSync;

  constructor(options: GitClientOptions = {}) {
    this.cwd = options.cwd ?? process.cwd();
    this.execFn = options.execFn ?? spawnSync;
  }

  forCwd(cwd: string): GitClient {
    return new GitClient({ cwd, execFn: this.execFn });
  }

  getCwd(): string {
    return this.cwd;
  }

  private run(args: string[], options: { cwd?: string } = {}): { status: number; stdout: string; stderr: string } {
    const res = this.execFn(args[0], args.slice(1), {
      cwd: options.cwd ?? this.cwd,
      encoding: "utf8",
      shell: false,
    });
    if (res.error) {
      throw res.error;
    }
    return {
      status: res.status ?? 1,
      stdout: (res.stdout ?? "").trim(),
      stderr: (res.stderr ?? "").trim(),
    };
  }

  runGit(args: string[], options: { cwd?: string; allowFailure?: boolean } = {}): { status: number; stdout: string; stderr: string } {
    const res = this.run(["git", ...args], { cwd: options.cwd });
    if (res.status !== 0 && !options.allowFailure) {
      throw new Error(`git ${args.join(" ")} failed: ${res.stderr || res.stdout}`);
    }
    return res;
  }

  fetch(remote = "origin"): void {
    this.runGit(["fetch", remote]);
  }

  clone(repoUrl: string, targetDir: string): void {
    this.runGit(["clone", repoUrl, targetDir]);
  }

  checkout(branch: string): void {
    this.runGit(["checkout", branch]);
  }

  worktreeAdd(worktreeDir: string, branchName: string, baseRef: string): string {
    // Idempotent: if worktree already exists at path, reuse it.
    const listRes = this.run(["git", "worktree", "list", "--porcelain"]);
    if (listRes.status === 0 && this.worktreeListIncludes(listRes.stdout, worktreeDir)) {
      return worktreeDir;
    }

    // Ensure parent dir exists for cleanliness.
    mkdirSync(join(worktreeDir, ".."), { recursive: true });

    // If branch already exists, add worktree using it; else create it from baseRef.
    const hasBranch = this.run(["git", "show-ref", "--verify", "--quiet", `refs/heads/${branchName}`], {});
    if (hasBranch.status === 0) {
      const res = this.run(["git", "worktree", "add", worktreeDir, branchName]);
      if (res.status !== 0) {
        // If it's already checked out in that worktree, treat as success.
        const listRes2 = this.run(["git", "worktree", "list", "--porcelain"]);
        if (listRes2.status === 0 && this.worktreeListIncludes(listRes2.stdout, worktreeDir)) {
          return worktreeDir;
        }
        throw new Error(`git worktree add failed: ${res.stderr || res.stdout}`);
      }
      return worktreeDir;
    }

    let res = this.run(["git", "worktree", "add", "-B", branchName, worktreeDir, baseRef]);
    if (res.status !== 0) {
      // Fallback: try without -B (branch may have been created concurrently).
      res = this.run(["git", "worktree", "add", worktreeDir, branchName]);
      if (res.status !== 0) {
        const listRes2 = this.run(["git", "worktree", "list", "--porcelain"]);
        if (listRes2.status === 0 && this.worktreeListIncludes(listRes2.stdout, worktreeDir)) {
          return worktreeDir;
        }
        throw new Error(`git worktree add failed: ${res.stderr || res.stdout}`);
      }
    }
    return worktreeDir;
  }

  private worktreeListIncludes(porcelain: string, worktreeDir: string): boolean {
    const needle = worktreeDir.replace(/\\/g, "/").toLowerCase();
    const lines = porcelain.split(/\r?\n/);
    for (const line of lines) {
      if (line.startsWith("worktree ")) {
        const value = line.slice("worktree ".length).trim().replace(/\\/g, "/").toLowerCase();
        if (value === needle) return true;
      }
    }
    return false;
  }

  private writeBodyFile(body: string): string {
    const dir = mkdtempSync(join(tmpdir(), "backtrack-pr-"));
    const filePath = join(dir, "body.md");
    writeFileSync(filePath, body, "utf8");
    return filePath;
  }

  private cleanupBodyFile(filePath: string): void {
    try {
      rmSync(filePath, { force: true });
      rmSync(join(filePath, ".."), { recursive: true, force: true });
    } catch {
      // Best-effort temp cleanup.
    }
  }

  worktreeRemove(worktreeDir: string): void {
    const res = this.run(["git", "worktree", "remove", "--force", worktreeDir]);
    if (res.status !== 0) {
      // If it's already gone, that's fine.
      const listRes = this.run(["git", "worktree", "list", "--porcelain"]);
      if (listRes.status === 0 && !this.worktreeListIncludes(listRes.stdout, worktreeDir)) {
        return;
      }
      throw new Error(`git worktree remove failed: ${res.stderr || res.stdout}`);
    }
  }

  worktree(caseId: string, branchName?: string, targetDir?: string): string {
    const bName = branchName ?? `backtrack/${caseId}`;
    const wDir = targetDir ?? join(this.cwd, "..", `worktree-${caseId}`);
    return this.worktreeAdd(wDir, bName, "HEAD");
  }

  private resolveHooksDir(): string {
    const res = this.run(["git", "rev-parse", "--git-path", "hooks"]);
    if (res.status === 0 && res.stdout) {
      const p = res.stdout.trim();
      return isAbsolute(p) ? p : resolve(this.cwd, p);
    }
    return join(this.cwd, ".git", "hooks");
  }

  private detectHookName(output: string): string | undefined {
    const lower = output.toLowerCase();
    const hookNames = ["pre-commit", "commit-msg", "pre-push", "prepare-commit-msg", "post-commit"] as const;

    const outputMentionsHook = hookNames.some((name) => lower.includes(name)) || lower.includes("hook");

    const hooksDir = this.resolveHooksDir();
    const hooksDirHasHook = hookNames.some((name) => existsSync(join(hooksDir, name)));

    const hooksPathRes = this.run(["git", "config", "--get", "core.hooksPath"], {});
    const configuredHooksPath = hooksPathRes.status === 0 ? hooksPathRes.stdout.trim() : "";
    const customHooksPathHasHook = configuredHooksPath.length > 0
      ? hookNames.some((name) => existsSync(join(configuredHooksPath, name)))
      : false;
    const customHooksPathConfigured = configuredHooksPath.length > 0;

    // Per spec: output mentions a hook, or hook files exist in the real hooks dir
    // (resolved via git rev-parse --git-path hooks, works in worktrees), or core.hooksPath is set.
    if (!outputMentionsHook && !hooksDirHasHook && !customHooksPathHasHook && !customHooksPathConfigured) {
      return undefined;
    }

    // Prefer the hook name the output mentions, when it is one we recognize.
    for (const name of hookNames) {
      if (lower.includes(name)) return name;
    }
    for (const name of hookNames) {
      if (existsSync(join(hooksDir, name))) return name;
    }
    if (configuredHooksPath.length > 0) {
      for (const name of hookNames) {
        if (existsSync(join(configuredHooksPath, name))) return name;
      }
    }
    return "hook";
  }

  commit(paths: string[], message: string): void {
    if (paths.length > 0) {
      const addRes = this.run(["git", "add", ...paths]);
      if (addRes.status !== 0) {
        throw new Error(`git add failed: ${addRes.stderr || addRes.stdout}`);
      }
    }
    const res = this.run(["git", "commit", "-m", message]);
    if (res.status !== 0 && !res.stdout.includes("nothing to commit")) {
      const combined = [res.stderr, res.stdout].filter((s) => s.length > 0).join("\n");
      const hookName = this.detectHookName(combined);
      if (hookName) {
        const tail = combined.length > 400 ? combined.slice(-400) : combined;
        throw new HookBlockedError(
          `git commit blocked by ${hookName} hook: ${combined}`,
          hookName,
          tail,
        );
      }
      throw new Error(`git commit failed: ${combined || "unknown error"}`);
    }
  }

  push(branch?: string, remote = "origin"): void {
    const b = branch ?? this.currentBranch();
    const res = this.run(["git", "push", "-u", remote, b]);
    if (res.status !== 0) {
      throw new Error(`git push failed: ${res.stderr || res.stdout}`);
    }
  }

  currentBranch(): string {
    const res = this.run(["git", "branch", "--show-current"]);
    return res.stdout || "main";
  }

  openPr(head: string, title: string, body: string, base = "main", idempotencyKey?: string): PrInfo {
    const marker = idempotencyKey ? `<!-- backtrack:idempotency=${idempotencyKey} -->` : "";
    const bodyWithMarker = marker && !body.includes(marker) ? `${body}\n\n${marker}` : body;

    // Idempotent: check if PR for head exists first via `gh pr list`
    const listRes = this.run(["gh", "pr", "list", "--head", head, "--json", "number,url,headRefName,title,body"]);
    if (listRes.status === 0 && listRes.stdout) {
      try {
        const prs = JSON.parse(listRes.stdout) as Array<PrInfo & { body?: string }>;
        const byKey = idempotencyKey ? prs.find((p) => (p.body ?? "").includes(marker)) : undefined;
        const found = byKey ?? prs[0];
        if (found) {
          return { number: found.number, url: found.url, headRefName: found.headRefName, title: found.title };
        }
      } catch {
        // ignore parse error and proceed to create
      }
    }

    const bodyFile = this.writeBodyFile(bodyWithMarker);
    let createError: string | undefined;
    try {
      const res = this.run(["gh", "pr", "create", "--head", head, "--base", base, "--title", title, "--body-file", bodyFile]);
      if (res.status !== 0) {
        createError = res.stderr || res.stdout;
        // Maybe PR already exists or created concurrently, check list again
        const retryList = this.run(["gh", "pr", "list", "--head", head, "--json", "number,url,headRefName,title,body"]);
        if (retryList.status === 0 && retryList.stdout) {
          try {
            const prs = JSON.parse(retryList.stdout) as Array<PrInfo & { body?: string }>;
            const byKey = idempotencyKey ? prs.find((p) => (p.body ?? "").includes(marker)) : undefined;
            const found = byKey ?? prs[0];
            if (found) {
              return { number: found.number, url: found.url, headRefName: found.headRefName, title: found.title };
            }
          } catch {}
        }
        throw new Error(`gh pr create failed: ${createError}`);
      }
    } finally {
      this.cleanupBodyFile(bodyFile);
    }

    // Get the created PR info
    const infoRes = this.run(["gh", "pr", "view", head, "--json", "number,url,headRefName,title"]);
    if (infoRes.status === 0 && infoRes.stdout) {
      try {
        return JSON.parse(infoRes.stdout) as PrInfo;
      } catch {}
    }

    return {
      number: 0,
      url: "",
      headRefName: head,
      title,
    };
  }

  merge(prNumberOrUrl: string | number, method = "squash"): void {
    const methodFlag = `--${method}`;
    const res = this.run(["gh", "pr", "merge", String(prNumberOrUrl), methodFlag, "--delete-branch"]);
    if (res.status !== 0) {
      throw new Error(`gh pr merge failed: ${res.stderr || res.stdout}`);
    }
  }

  label(prNumberOrUrl: string | number, labelName: string): void {
    const res = this.run(["gh", "pr", "edit", String(prNumberOrUrl), "--add-label", labelName]);
    if (res.status !== 0) {
      throw new Error(`gh pr edit label failed: ${res.stderr || res.stdout}`);
    }
  }

  comment(prNumberOrUrl: string | number, body: string, markerKey?: string): void {
    const marker = markerKey ? `<!-- backtrack:${markerKey} -->` : "";
    const fullBody = marker ? `${body}\n\n${marker}` : body;

    // Idempotent by marker if markerKey is provided
    if (markerKey) {
      const commentsRes = this.run(["gh", "pr", "view", String(prNumberOrUrl), "--json", "comments"]);
      if (commentsRes.status === 0 && commentsRes.stdout) {
        try {
          const data = JSON.parse(commentsRes.stdout) as { comments?: Array<{ body: string }> };
          const comments = data.comments ?? [];
          const exists = comments.some((c) => c.body && c.body.includes(marker));
          if (exists) {
            return; // Already commented with this marker
          }
        } catch {}
      }
    }

    const bodyFile = this.writeBodyFile(fullBody);
    try {
      const res = this.run(["gh", "pr", "comment", String(prNumberOrUrl), "--body-file", bodyFile]);
      if (res.status !== 0) {
        throw new Error(`gh pr comment failed: ${res.stderr || res.stdout}`);
      }
    } finally {
      this.cleanupBodyFile(bodyFile);
    }
  }
}
