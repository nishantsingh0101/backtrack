import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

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

export class GitClient {
  private cwd: string;
  private execFn: typeof spawnSync;

  constructor(options: GitClientOptions = {}) {
    this.cwd = options.cwd ?? process.cwd();
    this.execFn = options.execFn ?? spawnSync;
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

  fetch(remote = "origin"): void {
    const res = this.run(["git", "fetch", remote]);
    if (res.status !== 0) {
      throw new Error(`git fetch failed: ${res.stderr || res.stdout}`);
    }
  }

  clone(repoUrl: string, targetDir: string): void {
    const res = this.run(["git", "clone", repoUrl, targetDir]);
    if (res.status !== 0) {
      throw new Error(`git clone failed: ${res.stderr || res.stdout}`);
    }
  }

  worktree(caseId: string, branchName?: string, targetDir?: string): string {
    const bName = branchName ?? `backtrack/${caseId}`;
    const wDir = targetDir ?? join(this.cwd, "..", `worktree-${caseId}`);
    
    // Check if worktree already exists
    const listRes = this.run(["git", "worktree", "list", "--porcelain"]);
    if (listRes.stdout.includes(wDir)) {
      return wDir;
    }

    // Try adding worktree with new branch, or existing branch if it exists
    let res = this.run(["git", "worktree", "add", "-b", bName, wDir]);
    if (res.status !== 0) {
      // Branch might already exist
      res = this.run(["git", "worktree", "add", wDir, bName]);
      if (res.status !== 0) {
        throw new Error(`git worktree add failed: ${res.stderr || res.stdout}`);
      }
    }
    return wDir;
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
      throw new Error(`git commit failed: ${res.stderr || res.stdout}`);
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

  openPr(head: string, title: string, body: string, base = "main"): PrInfo {
    // Idempotent: check if PR for head exists first via `gh pr list`
    const listRes = this.run(["gh", "pr", "list", "--head", head, "--json", "number,url,headRefName,title"]);
    if (listRes.status === 0 && listRes.stdout) {
      try {
        const prs = JSON.parse(listRes.stdout) as PrInfo[];
        if (prs.length > 0) {
          return prs[0];
        }
      } catch {
        // ignore parse error and proceed to create
      }
    }

    const res = this.run(["gh", "pr", "create", "--head", head, "--base", base, "--title", title, "--body", body]);
    if (res.status !== 0) {
      // Maybe PR already exists or created concurrently, check list again
      const retryList = this.run(["gh", "pr", "list", "--head", head, "--json", "number,url,headRefName,title"]);
      if (retryList.status === 0 && retryList.stdout) {
        try {
          const prs = JSON.parse(retryList.stdout) as PrInfo[];
          if (prs.length > 0) {
            return prs[0];
          }
        } catch {}
      }
      throw new Error(`gh pr create failed: ${res.stderr || res.stdout}`);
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

    const res = this.run(["gh", "pr", "comment", String(prNumberOrUrl), "--body", fullBody]);
    if (res.status !== 0) {
      throw new Error(`gh pr comment failed: ${res.stderr || res.stdout}`);
    }
  }
}
