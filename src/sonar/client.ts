import { spawnSync, type SpawnSyncOptions } from "node:child_process";

export interface SonarClientOptions {
  baseUrl?: string;
  token?: string;
  fetchFn?: typeof globalThis.fetch;
}

export interface SonarTextRange {
  startLine: number;
  endLine: number;
  startOffset: number;
  endOffset: number;
}

export interface SonarIssue {
  key: string;
  rule: string;
  severity: string;
  status: string;
  message: string;
  component: string;
  line?: number;
  textRange?: SonarTextRange;
}

export type QualityGateStatus = "OK" | "ERROR" | "NONE";

export interface QualityGateResponse {
  projectStatus: {
    status: QualityGateStatus;
    conditions?: Array<{
      metricKey: string;
      status: string;
      actualValue?: string;
      errorThreshold?: string;
    }>;
  };
}

export class SonarClient {
  private baseUrl: string;
  private token?: string;
  private fetchFn: typeof globalThis.fetch;

  constructor(options: SonarClientOptions = {}) {
    this.baseUrl = (options.baseUrl ?? "https://sonarcloud.io").replace(/\/$/, "");
    this.token = options.token ?? process.env.SONAR_TOKEN;
    this.fetchFn = options.fetchFn ?? globalThis.fetch;
  }

  private async request<T>(path: string, params: Record<string, string> = {}): Promise<T> {
    const url = new URL(`${this.baseUrl}${path}`);
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== "") {
        url.searchParams.append(key, value);
      }
    }

    const headers: Record<string, string> = {
      Accept: "application/json",
    };

    if (this.token) {
      // SonarQube token auth can be passed as Basic auth with token as username and empty password
      const encoded = Buffer.from(`${this.token}:`).toString("base64");
      headers["Authorization"] = `Basic ${encoded}`;
    }

    const response = await this.fetchFn(url.toString(), {
      method: "GET",
      headers,
    });

    if (!response.ok) {
      const text = await response.text().catch(() => "");
      throw new Error(`SonarQube API error ${response.status} ${response.statusText}: ${text}`);
    }

    return (await response.json()) as T;
  }

  async issues(projectKey: string, rules: string[] = [], branch?: string): Promise<SonarIssue[]> {
    const allIssues: SonarIssue[] = [];
    let p = 1;
    const ps = 100;

    while (true) {
      const params: Record<string, string> = {
        projectKeys: projectKey,
        statuses: "OPEN,CONFIRMED,REOPENED",
        p: p.toString(),
        ps: ps.toString(),
      };

      if (rules.length > 0) {
        params.rules = rules.join(",");
      }

      if (branch) {
        params.branch = branch;
      }

      const data = await this.request<{
        issues?: SonarIssue[];
        paging?: { total: number; pageIndex: number; pageSize: number };
      }>("/api/issues/search", params);

      const pageIssues = data.issues ?? [];
      allIssues.push(...pageIssues);

      const paging = data.paging;
      const total = paging?.total ?? allIssues.length;
      if (!paging || allIssues.length >= total || pageIssues.length === 0) {
        break;
      }
      p++;
    }

    return allIssues;
  }

  async gate(projectKey: string, options: { branch?: string; pullRequest?: string } = {}): Promise<QualityGateStatus> {
    const params: Record<string, string> = {
      projectKey,
    };

    if (options.pullRequest) {
      params.pullRequest = options.pullRequest;
    } else if (options.branch) {
      params.branch = options.branch;
    }

    const data = await this.request<QualityGateResponse>("/api/qualitygates/project_status", params);
    return data.projectStatus?.status ?? "NONE";
  }

  async waitForAnalysis(
    projectKey: string,
    pullRequest: string,
    timeoutMs = 300000,
    pollIntervalMs = 5000,
  ): Promise<QualityGateStatus> {
    const startTime = Date.now();
    let interval = pollIntervalMs;

    while (true) {
      if (Date.now() - startTime > timeoutMs) {
        throw new Error(`Timed out waiting for analysis on PR ${pullRequest} for project ${projectKey}`);
      }

      try {
        const status = await this.gate(projectKey, { pullRequest });
        if (status === "OK" || status === "ERROR") {
          return status;
        }
      } catch {
        // May fail if analysis hasn't started yet or CI queue is waiting
      }

      await new Promise((resolve) => setTimeout(resolve, interval));
      interval = Math.min(interval * 1.5, 30000);
    }
  }
}
